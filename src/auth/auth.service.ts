import {
  BadRequestException,
  ConflictException,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { randomBytes, randomInt } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import {
  DUMMY_PASSWORD_HASH,
  hashPasswordAsync,
  safeEqualHex,
  sha256,
  verifyPasswordAsync,
} from './auth.crypto';
import type { AdminRole, MasjidStatus } from './auth.types';
import { ROLE_PERMISSIONS } from './permissions';
import { MailService } from '../mail/mail.service';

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
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly mail?: MailService,
  ) {}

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
        email: account.email,
        displayName: account.displayName ?? null,
        avatarUrl: account.avatarUrl ?? null,
        role: account.role,
        masjidId: account.masjidId,
        emailVerified: account.emailVerified ?? true,
        permissions: [...(ROLE_PERMISSIONS[account.role as AdminRole] ?? [])],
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
      emailVerificationRequired: !(account.emailVerified ?? true),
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

  async register(displayName: string, email: string, password: string) {
    const trimmedName = displayName.trim();
    if (trimmedName.length < 2 || trimmedName.length > 120) {
      throw new BadRequestException(
        'displayName must be between 2 and 120 characters',
      );
    }
    const normalized = email.trim().toLowerCase();
    if (password.length < 8 || password.length > 128) {
      throw new BadRequestException(
        'password must be between 8 and 128 characters',
      );
    }
    const existing = await this.prisma.adminAccount.findUnique({
      where: { email: normalized },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }
    const passwordHash = await hashPasswordAsync(password);
    const code = String(randomInt(100000, 1000000));
    const codeHash = sha256(code);
    const expiresAt = new Date(Date.now() + 20 * 60 * 1000);
    try {
      const account = await this.prisma.adminAccount.create({
        data: {
          email: normalized,
          displayName: trimmedName,
          passwordHash,
          role: 'PENDING_USER',
          masjidId: null,
          isActive: true,
          emailVerified: false,
          emailVerificationCodeHash: codeHash,
          emailVerificationExpiresAt: expiresAt,
        },
        include: { masjid: true },
      });
      await this.mail?.sendVerificationEmail({
        to: account.email,
        displayName: account.displayName,
        code,
      });
      return this.issueSession(account);
    } catch (error) {
      const code = (error as { code?: string } | null)?.code;
      if (
        code === 'P2002' ||
        String(error).toLowerCase().includes('unique constraint')
      ) {
        throw new ConflictException(
          'An account with this email already exists',
        );
      }
      throw error;
    }
  }

  async login(email: string, password: string) {
    const normalized = email.trim().toLowerCase();
    const account = await this.prisma.adminAccount.findUnique({
      where: { email: normalized },
      include: { masjid: true },
    });
    const valid = await verifyPasswordAsync(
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
      throw new UnauthorizedException('Invalid email or password');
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
      email: session.admin.email,
      displayName: session.admin.displayName ?? null,
      avatarUrl: session.admin.avatarUrl ?? null,
      role,
      masjidId: session.admin.masjidId,
      masjidStatus:
        (session.admin.masjid?.status as MasjidStatus | undefined) ?? null,
      emailVerified: session.admin.emailVerified ?? true,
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
      email: credential.name,
      role: 'MASJID_ADMIN' as const,
      masjidId: credential.masjidId,
      authType: 'api-key' as const,
      scopes: JSON.parse(credential.scopes) as string[],
    };
  }

  private formatAccount(account: any) {
    return {
      id: account.id,
      email: account.email,
      displayName: account.displayName ?? null,
      avatarUrl: account.avatarUrl ?? null,
      role: account.role,
      masjidId: account.masjidId,
      emailVerified: account.emailVerified ?? true,
      permissions: [...(ROLE_PERMISSIONS[account.role as AdminRole] ?? [])],
      masjid: account.masjid
        ? {
            id: account.masjid.id,
            slug: account.masjid.slug,
            name: account.masjid.name,
            status: account.masjid.status,
          }
        : null,
    };
  }

  async verifyEmail(code: string, opts: { actorId?: number; email?: string }) {
    const normalizedEmail = opts.email?.trim().toLowerCase();
    const account = opts.actorId
      ? await this.prisma.adminAccount.findUnique({
          where: { id: opts.actorId },
          include: { masjid: true },
        })
      : normalizedEmail
        ? await this.prisma.adminAccount.findUnique({
            where: { email: normalizedEmail },
            include: { masjid: true },
          })
        : null;

    if (!account || !account.isActive) {
      throw new BadRequestException('Invalid or expired verification code');
    }
    if (account.emailVerified) {
      return { verified: true, account: this.formatAccount(account) };
    }
    if (
      !account.emailVerificationCodeHash ||
      !account.emailVerificationExpiresAt ||
      account.emailVerificationExpiresAt <= new Date() ||
      !safeEqualHex(account.emailVerificationCodeHash, sha256(code.trim()))
    ) {
      throw new BadRequestException('Invalid or expired verification code');
    }

    const updated = await this.prisma.adminAccount.update({
      where: { id: account.id },
      data: {
        emailVerified: true,
        emailVerificationCodeHash: null,
        emailVerificationExpiresAt: null,
      },
      include: { masjid: true },
    });

    return { verified: true, account: this.formatAccount(updated) };
  }

  async resendVerification(opts: { actorId?: number; email?: string }) {
    const normalizedEmail = opts.email?.trim().toLowerCase();
    const account = opts.actorId
      ? await this.prisma.adminAccount.findUnique({
          where: { id: opts.actorId },
        })
      : normalizedEmail
        ? await this.prisma.adminAccount.findUnique({
            where: { email: normalizedEmail },
          })
        : null;

    if (!account || !account.isActive || account.emailVerified) {
      return { sent: true };
    }

    const code = String(randomInt(100000, 1000000));
    const codeHash = sha256(code);
    const expiresAt = new Date(Date.now() + 20 * 60 * 1000);

    await this.prisma.adminAccount.update({
      where: { id: account.id },
      data: {
        emailVerificationCodeHash: codeHash,
        emailVerificationExpiresAt: expiresAt,
      },
    });

    await this.mail?.sendVerificationEmail({
      to: account.email,
      displayName: account.displayName,
      code,
    });

    return { sent: true };
  }
}
