import { Injectable, UnauthorizedException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { DUMMY_PASSWORD_HASH, sha256, verifyPassword } from './auth.crypto';

const SESSION_DAYS = 7;
@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async login(username: string, password: string) {
    const normalized = username.trim().toLowerCase();
    const account = await this.prisma.adminAccount.findUnique({
      where: { username: normalized },
      include: { masjid: true },
    });
    // Always perform a single scrypt verification for unknown usernames too.
    const valid = account
      ? verifyPassword(password, account.passwordHash)
      : verifyPassword(password, DUMMY_PASSWORD_HASH);
    if (
      !account ||
      !valid ||
      !account.isActive ||
      (account.role === 'MASJID_ADMIN' &&
        (!account.masjid || !account.masjid.isActive))
    ) {
      throw new UnauthorizedException('Invalid username or password');
    }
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
        role: account.role,
        masjidId: account.masjidId,
        masjid: account.masjid
          ? {
              id: account.masjid.id,
              slug: account.masjid.slug,
              name: account.masjid.name,
            }
          : null,
      },
    };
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
      (session.admin.role === 'MASJID_ADMIN' &&
        (!session.admin.masjid || !session.admin.masjid.isActive))
    )
      return null;
    return {
      actorId: session.admin.id,
      username: session.admin.username,
      role: session.admin.role as 'PLATFORM_ADMIN' | 'MASJID_ADMIN',
      masjidId: session.admin.masjidId,
      authType: 'session' as const,
      scopes: ['admin:read', 'admin:write'],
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
      !credential.masjid.isActive
    )
      return null;
    // Update usage asynchronously so request authentication is not coupled to this write.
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
