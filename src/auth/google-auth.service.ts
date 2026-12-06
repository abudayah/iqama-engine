import {
  ForbiddenException,
  Injectable,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import {
  createPublicKey,
  randomBytes,
  verify as verifySignature,
  type JsonWebKey,
} from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

type GoogleClaims = {
  sub: string;
  email: string;
  email_verified: boolean | 'true';
  name?: string;
  picture?: string;
  aud: string;
  iss: string;
  exp: number;
  iat: number;
};

let cachedKeys:
  { expiresAt: number; keys: Record<string, JsonWebKey> } | undefined;

@Injectable()
export class GoogleAuthService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  onModuleInit() {
    if (
      process.env.ALLOW_GOOGLE_SIGNUP === 'true' &&
      !process.env.GOOGLE_CLIENT_ID
    ) {
      throw new Error(
        'GOOGLE_CLIENT_ID is required when Google sign-up is enabled',
      );
    }
  }

  private async googleKeys() {
    if (cachedKeys && cachedKeys.expiresAt > Date.now()) return cachedKeys.keys;
    const response = await fetch('https://www.googleapis.com/oauth2/v3/certs');
    if (!response.ok)
      throw new UnauthorizedException('Google token verification unavailable');
    const body = (await response.json()) as {
      keys: (JsonWebKey & { kid?: string })[];
    };
    const keys = Object.fromEntries(
      body.keys.filter((key) => key.kid).map((key) => [key.kid!, key]),
    );
    const cacheControl = response.headers.get('cache-control') ?? '';
    const maxAge = Number(cacheControl.match(/max-age=(\d+)/)?.[1] ?? 300);
    cachedKeys = {
      keys,
      expiresAt: Date.now() + Math.min(maxAge, 3600) * 1000,
    };
    return keys;
  }

  private async verifyIdToken(idToken: string): Promise<GoogleClaims> {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId)
      throw new ForbiddenException('Google sign-in is not configured');
    const parts = idToken.split('.');
    if (parts.length !== 3)
      throw new UnauthorizedException('Invalid Google credential');
    let header: { alg?: string; kid?: string };
    let claims: GoogleClaims;
    let signature: Buffer;
    try {
      header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
      claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
      signature = Buffer.from(parts[2], 'base64url');
    } catch {
      throw new UnauthorizedException('Invalid Google credential');
    }
    if (header.alg !== 'RS256' || !header.kid)
      throw new UnauthorizedException('Unsupported Google token');
    if (!(await this.googleKeys())[header.kid]) {
      cachedKeys = undefined;
      const refreshed = (await this.googleKeys())[header.kid];
      if (!refreshed)
        throw new UnauthorizedException('Unknown Google signing key');
    }
    const key = (await this.googleKeys())[header.kid];
    if (!key) throw new UnauthorizedException('Unknown Google signing key');
    const validSignature = verifySignature(
      'RSA-SHA256',
      Buffer.from(parts[0] + '.' + parts[1]),
      createPublicKey({ key, format: 'jwk' }),
      signature,
    );
    const now = Math.floor(Date.now() / 1000);
    if (
      !validSignature ||
      claims.aud !== clientId ||
      !['accounts.google.com', 'https://accounts.google.com'].includes(
        claims.iss,
      ) ||
      !claims.sub ||
      !claims.email ||
      !(claims.email_verified === true || claims.email_verified === 'true') ||
      !Number.isFinite(claims.exp) ||
      claims.exp <= now ||
      !Number.isFinite(claims.iat) ||
      claims.iat > now + 60
    )
      throw new UnauthorizedException(
        'Google credential is invalid or expired',
      );
    return claims;
  }

  async signIn(idToken: string) {
    const claims = await this.verifyIdToken(idToken);
    const identity = await this.prisma.authIdentity.findUnique({
      where: {
        provider_providerUserId: {
          provider: 'google',
          providerUserId: claims.sub,
        },
      },
    });
    if (identity)
      return this.auth.createSessionForAccount(identity.adminAccountId);

    const email = claims.email.trim().toLowerCase();
    const existing = await this.prisma.adminAccount.findUnique({
      where: { email },
    });
    if (existing) {
      if (!existing.isActive)
        throw new UnauthorizedException('Account is inactive');
      await this.prisma.$transaction([
        this.prisma.authIdentity.create({
          data: {
            adminAccountId: existing.id,
            provider: 'google',
            providerUserId: claims.sub,
            email,
          },
        }),
        this.prisma.auditLog.create({
          data: {
            actorId: existing.id,
            actorRole: existing.role,
            masjidId: existing.masjidId,
            action: 'AUTH_GOOGLE_LINKED',
            resourceType: 'AuthIdentity',
            afterJson: JSON.stringify({ provider: 'google', email }),
          },
        }),
      ]);
      return this.auth.createSessionForAccount(existing.id);
    }

    if (process.env.ALLOW_GOOGLE_SIGNUP !== 'true') {
      throw new ForbiddenException('Google sign-up is disabled');
    }
    const base =
      email
        .split('@')[0]
        .toLowerCase()
        .replace(/[^a-z0-9._-]/g, '')
        .slice(0, 48) || 'user';
    const username = `${base}-${cryptoRandomSuffix()}`;
    const account = await this.prisma.adminAccount.create({
      data: {
        username,
        email,
        displayName: claims.name?.slice(0, 120),
        avatarUrl: claims.picture,
        role: 'PENDING_USER',
        passwordHash: null,
        identities: {
          create: { provider: 'google', providerUserId: claims.sub, email },
        },
      },
    });
    return this.auth.createSessionForAccount(account.id);
  }
}

function cryptoRandomSuffix(): string {
  return randomBytes(5).toString('hex');
}
