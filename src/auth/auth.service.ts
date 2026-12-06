import { Injectable, UnauthorizedException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { DUMMY_PASSWORD_HASH, sha256, verifyPassword } from './auth.crypto';
import type { AdminRole, MasjidStatus } from './auth.types';
import { ROLE_PERMISSIONS } from './permissions';

const SESSION_DAYS = 7;
const MASJID_ROLES = new Set<string>([
  'MASJID_OWNER',
  'MASJID_ADMIN',
  'MASJID_EDITOR',
]);

function isMasjidBlockedForAccount(
  role: string,
  masjid: { isActive: boolean; status?: string | null } | null | undefined,
): boolean {
  if (MASJID_ROLES.has(role) && !masjid) return true;
  if (!masjid) return false;
  return !masjid.isActive || masjid.status === 'SUSPENDED';
}

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  private async issueSession(account: any) {
    const token = randomBytes(32).toString('base64url');
    const csrf = randomBytes(24).toString('base64url');
    const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
    await this.prisma.$transaction([
      this.prisma.adminSession.create({
        data: {
          adminId: account.id,
          tokenHash: sha256(token),
          csrfHash: sha256(csrf),
          expiresAt,
        },
      }),
      this.prisma.adminAccount.update({
        where: { id: account.id },
        data: { lastLoginAt: new Date() },
      }),
    ]);
    return {
      token,
      csrf,
      expiresAt,
      account: {
        id: account.id,
        username: account.username,
        email: account.email ?? null,
        displayName: account.displayName ?? null,
        avatarUrl: account.avatarUrl ?? null,
        role: account.role,
        masjidId: account.masjidId,
        masjid: account.masjid
          ? {
              id: account.masjid.id,
              slug: account.masjid.slug,
              name: account.masjid.name,
              status: account.masjid.status,
            }
          : null,
      },
      onboardingRequired:
        account.masjidId === null && account.role === 'PENDING_USER',
    };
  }

  async createSessionForAccount(adminId: number) {
    const account = await this.prisma.adminAccount.findUnique({
      where: { id: adminId },
      include: { masjid: true },
    });
    if (
      !account ||
      !account.isActive ||
      isMasjidBlockedForAccount(account.role, account.masjid)
    ) {
      throw new UnauthorizedException('Account is inactive');
    }
    return this.issueSession(account);
  }

  async login(username: string, password: string) {
    const normalized = username.trim().toLowerCase();
    const account = await this.prisma.adminAccount.findUnique({
      where: { username: normalized },
      include: { masjid: true },
    });
    const valid = verifyPassword(
      password,
      account?.passwordHash ?? DUMMY_PASSWORD_HASH,
    );
    if (
      !account ||
      !account.passwordHash ||
      !valid ||
      !account.isActive ||
      isMasjidBlockedForAccount(account.role, account.masjid)
    ) {
      throw new UnauthorizedException('Invalid username or password');
    }
    return this.issueSession(account);
  }

  async logout(token: string): Promise<void> {
    await this.prisma.adminSession.deleteMany({
      where: { tokenHash: sha256(token) },
    });
  }

  async authenticateSession(token: string) {
    const session = await this.prisma.adminSession.findUnique({
      where: { tokenHash: sha256(token) },
      include: { admin: { include: { masjid: true } } },
    });
    if (
      !session ||
      session.expiresAt <= new Date() ||
      !session.admin.isActive ||
      isMasjidBlockedForAccount(session.admin.role, session.admin.masjid)
    )
      return null;
    const role = session.admin.role as AdminRole;
    return {
      actorId: session.admin.id,
      username: session.admin.username,
      email: session.admin.email ?? null,
      displayName: session.admin.displayName ?? null,
      avatarUrl: session.admin.avatarUrl ?? null,
      role,
      masjidId: session.admin.masjidId,
      masjidStatus:
        (session.admin.masjid?.status as MasjidStatus | undefined) ?? null,
      authType: 'session' as const,
      scopes: ['admin:read', 'admin:write'],
      permissions: [...(ROLE_PERMISSIONS[role] ?? [])],
      csrfHash: session.csrfHash,
    };
  }

  async authenticateApiKey(key: string) {
    const credential = await this.prisma.apiCredential.findUnique({
      where: { keyHash: sha256(key) },
      include: { masjid: true },
    });
    if (
      !credential ||
      credential.revokedAt ||
      (credential.expiresAt && credential.expiresAt <= new Date()) ||
      !credential.masjid.isActive ||
      credential.masjid.status !== 'ACTIVE'
    )
      return null;
    void this.prisma.apiCredential
      .update({
        where: { id: credential.id },
        data: { lastUsedAt: new Date() },
      })
      .catch(() => undefined);
    return {
      actorId: credential.createdBy ?? 0,
      username: credential.name,
      role: 'MASJID_ADMIN' as const,
      masjidId: credential.masjidId,
      authType: 'api-key' as const,
      scopes: JSON.parse(credential.scopes) as string[],
    };
  }
}
