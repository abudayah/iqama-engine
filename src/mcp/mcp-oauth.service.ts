import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { ROLE_PERMISSIONS } from '../auth/permissions';
import type { McpPrincipal } from './mcp.types';

export const MCP_SUPERADMIN_SCOPE = 'mcp:superadmin';
export const MCP_PARTNER_SCOPE = 'mcp:partner';
/** Backward-compat alias */
export const MCP_OAUTH_SCOPE = MCP_SUPERADMIN_SCOPE;

const PARTNER_ROLES = new Set([
  'MASJID_OWNER',
  'MASJID_ADMIN',
  'MASJID_EDITOR',
]);

const AUTH_CODE_TTL_MS = 5 * 60 * 1000;
const ACCESS_TOKEN_TTL_SECONDS = 3600;
const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 3600;

function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function sha256Base64Url(value: string): string {
  return createHash('sha256').update(value).digest('base64url');
}

function safeEqual(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb);
}

function oauthError(
  status: HttpStatus,
  error: string,
  errorDescription: string,
): HttpException {
  return new HttpException(
    { error, error_description: errorDescription },
    status,
  );
}

export function resolvePublicOrigin(req: Request): string {
  const configured = process.env.PUBLIC_ORIGIN?.trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured;
  }
  const forwardedProto = req.headers['x-forwarded-proto'];
  const protoRaw = Array.isArray(forwardedProto)
    ? forwardedProto[0]
    : forwardedProto;
  const proto = (
    protoRaw?.split(',')[0]?.trim() ||
    req.protocol ||
    'https'
  ).toLowerCase();
  const forwardedHost = req.headers['x-forwarded-host'];
  const hostRaw = Array.isArray(forwardedHost)
    ? forwardedHost[0]
    : forwardedHost;
  const host =
    hostRaw?.split(',')[0]?.trim() || req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

export function resolveFrontendOrigin(req: Request): string {
  const rawCors = process.env.CORS_ORIGIN ?? '';
  const firstOrigin = rawCors
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .find((o) => /^https?:\/\//i.test(o));
  return firstOrigin || resolvePublicOrigin(req);
}

export function isAllowedRedirectUri(uri: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(uri);
  } catch {
    return false;
  }
  if (parsed.hash) return false;

  const host = parsed.hostname.toLowerCase();
  if (parsed.protocol === 'http:') {
    return host === 'localhost' || host === '127.0.0.1';
  }
  if (parsed.protocol !== 'https:') return false;

  if (
    host === 'claude.ai' ||
    host === 'claude.com' ||
    host.endsWith('.claude.ai') ||
    host.endsWith('.claude.com') ||
    host.endsWith('.anthropic.com')
  ) {
    return true;
  }

  const extra = (process.env.MCP_OAUTH_ALLOWED_REDIRECT_ORIGINS ?? '')
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, '').toLowerCase())
    .filter(Boolean);
  return extra.includes(parsed.origin.toLowerCase());
}

export function redirectUriMatches(
  registeredUris: string[],
  candidate: string,
): boolean {
  if (registeredUris.includes(candidate)) return true;

  // RFC 8252 Section 7.3: loopback redirect URIs match port-agnostically
  let candUrl: URL;
  try {
    candUrl = new URL(candidate);
  } catch {
    return false;
  }
  const candHost = candUrl.hostname.toLowerCase();
  if (
    candUrl.protocol !== 'http:' ||
    (candHost !== 'localhost' && candHost !== '127.0.0.1')
  ) {
    return false;
  }
  return registeredUris.some((reg) => {
    try {
      const regUrl = new URL(reg);
      return (
        regUrl.protocol === 'http:' &&
        regUrl.hostname.toLowerCase() === candHost &&
        regUrl.pathname === candUrl.pathname
      );
    } catch {
      return false;
    }
  });
}

type AccountWithMasjid = {
  id: number;
  email: string;
  role: string;
  isActive: boolean;
  masjidId: number | null;
  masjid: {
    id: number;
    slug: string;
    name: string;
    timezone: string;
    status: string;
    isActive: boolean;
  } | null;
};

type EligibilityResult =
  | { kind: 'superadmin'; scopeToIssue: 'mcp:superadmin'; masjid: null }
  | {
      kind: 'partner';
      scopeToIssue: 'mcp:partner';
      masjid: NonNullable<AccountWithMasjid['masjid']>;
    };

export function assertEligibleMcpAccount(
  account: AccountWithMasjid,
): EligibilityResult {
  if (!account.isActive) {
    throw new ForbiddenException('Account is inactive');
  }
  if (account.role === 'PLATFORM_ADMIN') {
    return {
      kind: 'superadmin',
      scopeToIssue: MCP_SUPERADMIN_SCOPE,
      masjid: null,
    };
  }
  if (PARTNER_ROLES.has(account.role)) {
    if (!account.masjidId || !account.masjid) {
      throw new ForbiddenException('Partner account has no associated masjid');
    }
    if (!account.masjid.isActive) {
      throw new ForbiddenException('Masjid account is inactive');
    }
    if (account.masjid.status === 'SUSPENDED') {
      throw new ForbiddenException('Masjid is suspended');
    }
    return {
      kind: 'partner',
      scopeToIssue: MCP_PARTNER_SCOPE,
      masjid: account.masjid,
    };
  }
  throw new ForbiddenException(
    'Only active platform admins and masjid partner admins can authorize MCP access',
  );
}

@Injectable()
export class McpOAuthService {
  constructor(private readonly prisma: PrismaService) {}

  getProtectedResourceMetadata(origin: string) {
    return {
      resource: `${origin}/api/v1/mcp`,
      authorization_servers: [`${origin}/api/v1/mcp/oauth`],
      bearer_methods_supported: ['header'],
      scopes_supported: [MCP_SUPERADMIN_SCOPE, MCP_PARTNER_SCOPE],
    };
  }

  getAuthorizationServerMetadata(origin: string) {
    const issuer = `${origin}/api/v1/mcp/oauth`;
    return {
      issuer,
      authorization_endpoint: `${issuer}/authorize`,
      token_endpoint: `${issuer}/token`,
      registration_endpoint: `${issuer}/register`,
      revocation_endpoint: `${issuer}/revoke`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: [
        'none',
        'client_secret_post',
        'client_secret_basic',
      ],
      scopes_supported: [MCP_SUPERADMIN_SCOPE, MCP_PARTNER_SCOPE],
    };
  }

  async registerClient(input: {
    client_name?: string;
    redirect_uris?: string[];
    grant_types?: string[];
    response_types?: string[];
    token_endpoint_auth_method?: string;
  }) {
    const redirectUris = Array.isArray(input.redirect_uris)
      ? input.redirect_uris.filter(
          (u): u is string => typeof u === 'string' && u.trim().length > 0,
        )
      : [];
    if (redirectUris.length === 0 || redirectUris.length > 10) {
      throw oauthError(
        HttpStatus.BAD_REQUEST,
        'invalid_redirect_uri',
        'Provide between 1 and 10 valid redirect_uris',
      );
    }
    for (const uri of redirectUris) {
      if (!isAllowedRedirectUri(uri)) {
        throw oauthError(
          HttpStatus.BAD_REQUEST,
          'invalid_redirect_uri',
          `Redirect URI is not allowed: ${uri}`,
        );
      }
    }

    const authMethod =
      input.token_endpoint_auth_method === 'client_secret_post' ||
      input.token_endpoint_auth_method === 'client_secret_basic'
        ? input.token_endpoint_auth_method
        : 'none';
    const clientName =
      typeof input.client_name === 'string' && input.client_name.trim()
        ? input.client_name.trim().slice(0, 120)
        : 'Claude MCP Client';
    const grantTypes = ['authorization_code', 'refresh_token'];
    const clientId = `mcp_${randomBytes(16).toString('base64url')}`;
    const clientSecret =
      authMethod === 'client_secret_post' ||
      authMethod === 'client_secret_basic'
        ? `mcps_${randomBytes(24).toString('base64url')}`
        : undefined;

    await this.prisma.mcpOAuthClient.create({
      data: {
        clientId,
        clientName,
        redirectUris: JSON.stringify(redirectUris),
        grantTypes: JSON.stringify(grantTypes),
        tokenEndpointAuthMethod: authMethod,
        clientSecretHash: clientSecret ? sha256Hex(clientSecret) : null,
      },
    });

    return {
      client_id: clientId,
      ...(clientSecret ? { client_secret: clientSecret } : {}),
      client_name: clientName,
      redirect_uris: redirectUris,
      grant_types: grantTypes,
      response_types: ['code'],
      token_endpoint_auth_method: authMethod,
      client_id_issued_at: Math.floor(Date.now() / 1000),
    };
  }

  async validateAuthorizeParams(params: {
    response_type?: string;
    client_id?: string;
    redirect_uri?: string;
    code_challenge?: string;
    code_challenge_method?: string;
    state?: string;
    scope?: string;
    resource?: string;
  }) {
    if (params.response_type !== 'code') {
      throw new BadRequestException('response_type must be "code"');
    }
    const clientId = params.client_id?.trim();
    const redirectUri = params.redirect_uri?.trim();
    const codeChallenge = params.code_challenge?.trim();
    const codeChallengeMethod = params.code_challenge_method?.trim();

    if (!clientId || !redirectUri) {
      throw new BadRequestException('client_id and redirect_uri are required');
    }
    if (!codeChallenge || !/^[A-Za-z0-9_-]{43,128}$/.test(codeChallenge)) {
      throw new BadRequestException(
        'Valid PKCE code_challenge (S256) is required',
      );
    }
    if (codeChallengeMethod !== 'S256') {
      throw new BadRequestException('code_challenge_method must be "S256"');
    }

    const client = await this.prisma.mcpOAuthClient.findUnique({
      where: { clientId },
    });
    if (!client) {
      throw new BadRequestException('Unknown OAuth client_id');
    }
    const registeredUris = JSON.parse(client.redirectUris) as string[];
    if (
      !isAllowedRedirectUri(redirectUri) ||
      !redirectUriMatches(registeredUris, redirectUri)
    ) {
      throw new BadRequestException(
        'redirect_uri does not match registered client',
      );
    }

    let redirectOrigin = '';
    try {
      redirectOrigin = new URL(redirectUri).origin;
    } catch {
      throw new BadRequestException('Invalid redirect_uri');
    }

    return {
      clientId: client.clientId,
      clientName: client.clientName,
      redirectUri,
      redirectOrigin,
      codeChallenge,
      codeChallengeMethod: 'S256' as const,
      state: params.state?.trim() || undefined,
      // scope is always derived server-side during approve; here we just pass-through for display
      scope: params.scope?.trim() || MCP_SUPERADMIN_SCOPE,
      resource: params.resource?.trim() || undefined,
    };
  }

  async getAuthorizeInfo(
    params: {
      client_id?: string;
      redirect_uri?: string;
      code_challenge?: string;
      code_challenge_method?: string;
      state?: string;
      scope?: string;
      resource?: string;
    },
    adminAccountId: number,
  ) {
    const validated = await this.validateAuthorizeParams({
      response_type: 'code',
      ...params,
    });

    const account = await this.prisma.adminAccount.findUnique({
      where: { id: adminAccountId },
      select: {
        id: true,
        email: true,
        role: true,
        isActive: true,
        masjidId: true,
        masjid: {
          select: {
            id: true,
            slug: true,
            name: true,
            timezone: true,
            status: true,
            isActive: true,
          },
        },
      },
    });
    if (!account) {
      throw new ForbiddenException('Account not found');
    }

    const eligibility = assertEligibleMcpAccount(account);

    let masjid: {
      id: number;
      slug: string;
      name: string;
      timezone: string;
      status: string;
    } | null = null;

    if (eligibility.kind === 'partner') {
      masjid = {
        id: eligibility.masjid.id,
        slug: eligibility.masjid.slug,
        name: eligibility.masjid.name,
        timezone: eligibility.masjid.timezone,
        status: eligibility.masjid.status,
      };
    } else {
      const primary = await this.prisma.masjid?.findUnique?.({
        where: { id: 1 },
        select: {
          id: true,
          slug: true,
          name: true,
          timezone: true,
          status: true,
        },
      });
      masjid = primary ?? {
        id: 1,
        slug: 'masjid-al-hidayah',
        name: 'Masjid al-Hidayah',
        timezone: 'America/Vancouver',
        status: 'ACTIVE',
      };
    }

    return {
      clientId: validated.clientId,
      clientName: validated.clientName,
      redirectOrigin: validated.redirectOrigin,
      scope: eligibility.scopeToIssue,
      role: account.role,
      masjid,
    };
  }

  async approveAuthorization(
    params: {
      client_id: string;
      redirect_uri: string;
      code_challenge: string;
      code_challenge_method: string;
      state?: string;
      scope?: string;
      resource?: string;
    },
    adminAccountId: number,
  ) {
    const validated = await this.validateAuthorizeParams({
      response_type: 'code',
      ...params,
    });

    const account = await this.prisma.adminAccount.findUnique({
      where: { id: adminAccountId },
      select: {
        id: true,
        email: true,
        role: true,
        isActive: true,
        masjidId: true,
        masjid: {
          select: {
            id: true,
            slug: true,
            name: true,
            timezone: true,
            status: true,
            isActive: true,
          },
        },
      },
    });
    if (!account) {
      throw new ForbiddenException('Account not found');
    }

    const eligibility = assertEligibleMcpAccount(account);
    const issuedScope = eligibility.scopeToIssue;

    const rawCode = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + AUTH_CODE_TTL_MS);

    await this.prisma.$transaction([
      this.prisma.mcpOAuthCode.create({
        data: {
          codeHash: sha256Hex(rawCode),
          clientId: validated.clientId,
          adminAccountId: account.id,
          redirectUri: validated.redirectUri,
          codeChallenge: validated.codeChallenge,
          codeChallengeMethod: validated.codeChallengeMethod,
          scope: issuedScope,
          resource: validated.resource ?? null,
          expiresAt,
        },
      }),
      this.prisma.auditLog.create({
        data: {
          actorId: account.id,
          actorRole: account.role,
          masjidId:
            eligibility.kind === 'partner' ? (account.masjidId ?? null) : null,
          action: 'MCP_OAUTH_AUTHORIZED',
          resourceType: 'McpOAuthClient',
          resourceId: validated.clientId,
          afterJson: JSON.stringify({
            clientName: validated.clientName,
            redirectOrigin: validated.redirectOrigin,
            scope: issuedScope,
            via: 'mcp',
          }),
        },
      }),
    ]);

    const redirect = new URL(validated.redirectUri);
    redirect.searchParams.set('code', rawCode);
    if (validated.state) {
      redirect.searchParams.set('state', validated.state);
    }
    return { redirectUrl: redirect.toString() };
  }

  async exchangeToken(body: {
    grant_type?: string;
    code?: string;
    redirect_uri?: string;
    client_id?: string;
    client_secret?: string;
    code_verifier?: string;
    refresh_token?: string;
  }) {
    const grantType = body.grant_type?.trim();
    if (grantType === 'authorization_code') {
      return this.exchangeAuthorizationCode(body);
    }
    if (grantType === 'refresh_token') {
      return this.exchangeRefreshToken(body);
    }
    throw oauthError(
      HttpStatus.BAD_REQUEST,
      'unsupported_grant_type',
      'Supported grant_types are authorization_code and refresh_token',
    );
  }

  private async verifyClientSecretIfRequired(
    client: {
      clientId: string;
      tokenEndpointAuthMethod: string;
      clientSecretHash: string | null;
    },
    clientSecret?: string,
  ) {
    if (
      client.tokenEndpointAuthMethod !== 'client_secret_post' &&
      client.tokenEndpointAuthMethod !== 'client_secret_basic'
    )
      return;
    if (
      !clientSecret ||
      !client.clientSecretHash ||
      !safeEqual(sha256Hex(clientSecret), client.clientSecretHash)
    ) {
      throw oauthError(
        HttpStatus.UNAUTHORIZED,
        'invalid_client',
        'Invalid client_secret',
      );
    }
  }

  private async exchangeAuthorizationCode(body: {
    code?: string;
    redirect_uri?: string;
    client_id?: string;
    client_secret?: string;
    code_verifier?: string;
  }) {
    const code = body.code?.trim();
    const redirectUri = body.redirect_uri?.trim();
    const clientId = body.client_id?.trim();
    const codeVerifier = body.code_verifier?.trim();

    if (!code || !redirectUri || !clientId || !codeVerifier) {
      throw oauthError(
        HttpStatus.BAD_REQUEST,
        'invalid_request',
        'code, redirect_uri, client_id, and code_verifier are required',
      );
    }

    const client = await this.prisma.mcpOAuthClient.findUnique({
      where: { clientId },
    });
    if (!client) {
      throw oauthError(
        HttpStatus.UNAUTHORIZED,
        'invalid_client',
        'Unknown client_id',
      );
    }
    await this.verifyClientSecretIfRequired(client, body.client_secret);

    const codeHash = sha256Hex(code);
    const now = new Date();

    return this.prisma.$transaction(async (tx) => {
      const record = await tx.mcpOAuthCode.findUnique({
        where: { codeHash },
        include: {
          adminAccount: {
            select: {
              id: true,
              email: true,
              role: true,
              isActive: true,
              masjidId: true,
              masjid: {
                select: {
                  id: true,
                  slug: true,
                  name: true,
                  timezone: true,
                  status: true,
                  isActive: true,
                },
              },
            },
          },
        },
      });
      if (
        !record ||
        record.usedAt !== null ||
        record.expiresAt <= now ||
        record.clientId !== clientId ||
        record.redirectUri !== redirectUri
      ) {
        throw oauthError(
          HttpStatus.BAD_REQUEST,
          'invalid_grant',
          'Authorization code is invalid, expired, or already used',
        );
      }

      const computedChallenge = sha256Base64Url(codeVerifier);
      if (!safeEqual(computedChallenge, record.codeChallenge)) {
        throw oauthError(
          HttpStatus.BAD_REQUEST,
          'invalid_grant',
          'PKCE code_verifier verification failed',
        );
      }

      const consumed = await tx.mcpOAuthCode.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (consumed.count !== 1) {
        throw oauthError(
          HttpStatus.BAD_REQUEST,
          'invalid_grant',
          'Authorization code has already been used',
        );
      }

      let eligibility: EligibilityResult;
      try {
        eligibility = assertEligibleMcpAccount(record.adminAccount);
      } catch {
        throw oauthError(
          HttpStatus.BAD_REQUEST,
          'invalid_grant',
          'Authorizing account is no longer eligible for MCP access',
        );
      }

      const accessToken = `iqm_at_${randomBytes(32).toString('base64url')}`;
      const refreshToken = `iqm_rt_${randomBytes(32).toString('base64url')}`;
      const accessExpiresAt = new Date(
        now.getTime() + ACCESS_TOKEN_TTL_SECONDS * 1000,
      );
      const refreshExpiresAt = new Date(
        now.getTime() + REFRESH_TOKEN_TTL_SECONDS * 1000,
      );

      await tx.mcpOAuthToken.create({
        data: {
          accessTokenHash: sha256Hex(accessToken),
          refreshTokenHash: sha256Hex(refreshToken),
          clientId,
          adminAccountId: record.adminAccountId,
          scope: eligibility.scopeToIssue,
          accessExpiresAt,
          refreshExpiresAt,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: record.adminAccountId,
          actorRole: record.adminAccount.role,
          masjidId:
            eligibility.kind === 'partner'
              ? (record.adminAccount.masjidId ?? null)
              : null,
          action: 'MCP_OAUTH_TOKEN_ISSUED',
          resourceType: 'McpOAuthClient',
          resourceId: clientId,
          afterJson: JSON.stringify({
            scope: eligibility.scopeToIssue,
            via: 'mcp',
          }),
        },
      });

      return {
        access_token: accessToken,
        token_type: 'Bearer',
        expires_in: ACCESS_TOKEN_TTL_SECONDS,
        refresh_token: refreshToken,
        scope: eligibility.scopeToIssue,
      };
    });
  }

  private async exchangeRefreshToken(body: {
    refresh_token?: string;
    client_id?: string;
    client_secret?: string;
  }) {
    const rawRefresh = body.refresh_token?.trim();
    const clientId = body.client_id?.trim();
    if (!rawRefresh) {
      throw oauthError(
        HttpStatus.BAD_REQUEST,
        'invalid_request',
        'refresh_token is required',
      );
    }

    const refreshTokenHash = sha256Hex(rawRefresh);
    const now = new Date();

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.mcpOAuthToken.findUnique({
        where: { refreshTokenHash },
        include: {
          client: true,
          adminAccount: {
            select: {
              id: true,
              email: true,
              role: true,
              isActive: true,
              masjidId: true,
              masjid: {
                select: {
                  id: true,
                  slug: true,
                  name: true,
                  timezone: true,
                  status: true,
                  isActive: true,
                },
              },
            },
          },
        },
      });
      if (
        !existing ||
        existing.revokedAt !== null ||
        existing.refreshExpiresAt <= now ||
        (clientId && existing.clientId !== clientId)
      ) {
        throw oauthError(
          HttpStatus.BAD_REQUEST,
          'invalid_grant',
          'Refresh token is invalid, expired, or revoked',
        );
      }

      await this.verifyClientSecretIfRequired(
        existing.client,
        body.client_secret,
      );

      let eligibility: EligibilityResult;
      try {
        eligibility = assertEligibleMcpAccount(existing.adminAccount);
      } catch {
        throw oauthError(
          HttpStatus.BAD_REQUEST,
          'invalid_grant',
          'Account is no longer eligible for MCP access',
        );
      }

      const rotated = await tx.mcpOAuthToken.updateMany({
        where: {
          id: existing.id,
          revokedAt: null,
          refreshExpiresAt: { gt: now },
        },
        data: { revokedAt: now },
      });
      if (rotated.count !== 1) {
        throw oauthError(
          HttpStatus.BAD_REQUEST,
          'invalid_grant',
          'Refresh token has already been rotated',
        );
      }

      const accessToken = `iqm_at_${randomBytes(32).toString('base64url')}`;
      const refreshToken = `iqm_rt_${randomBytes(32).toString('base64url')}`;
      const accessExpiresAt = new Date(
        now.getTime() + ACCESS_TOKEN_TTL_SECONDS * 1000,
      );
      const refreshExpiresAt = new Date(
        now.getTime() + REFRESH_TOKEN_TTL_SECONDS * 1000,
      );

      await tx.mcpOAuthToken.create({
        data: {
          accessTokenHash: sha256Hex(accessToken),
          refreshTokenHash: sha256Hex(refreshToken),
          clientId: existing.clientId,
          adminAccountId: existing.adminAccountId,
          scope: eligibility.scopeToIssue,
          accessExpiresAt,
          refreshExpiresAt,
        },
      });

      return {
        access_token: accessToken,
        token_type: 'Bearer',
        expires_in: ACCESS_TOKEN_TTL_SECONDS,
        refresh_token: refreshToken,
        scope: eligibility.scopeToIssue,
      };
    });
  }

  async revokeToken(rawToken?: string): Promise<void> {
    const token = rawToken?.trim();
    if (!token) return;
    const hash = sha256Hex(token);
    await this.prisma.mcpOAuthToken.updateMany({
      where: {
        revokedAt: null,
        OR: [{ accessTokenHash: hash }, { refreshTokenHash: hash }],
      },
      data: { revokedAt: new Date() },
    });
  }

  async verifyAccessToken(rawToken: string): Promise<McpPrincipal | null> {
    if (!rawToken.startsWith('iqm_at_')) return null;
    const accessTokenHash = sha256Hex(rawToken);
    const now = new Date();
    const record = await this.prisma.mcpOAuthToken.findUnique({
      where: { accessTokenHash },
      include: {
        adminAccount: {
          select: {
            id: true,
            email: true,
            role: true,
            isActive: true,
            masjidId: true,
            masjid: {
              select: {
                id: true,
                slug: true,
                name: true,
                timezone: true,
                status: true,
                isActive: true,
              },
            },
          },
        },
      },
    });
    if (!record || record.revokedAt !== null || record.accessExpiresAt <= now) {
      return null;
    }

    let eligibility: EligibilityResult;
    try {
      eligibility = assertEligibleMcpAccount(record.adminAccount);
    } catch {
      return null;
    }

    void this.prisma.mcpOAuthToken
      .update({
        where: { id: record.id },
        data: { lastUsedAt: now },
      })
      .catch(() => undefined);

    if (eligibility.kind === 'superadmin') {
      return {
        kind: 'superadmin',
        authMethod: 'oauth',
        actorId: record.adminAccount.id,
        actorRole: 'PLATFORM_ADMIN',
        email: record.adminAccount.email,
        masjidId: 1,
        scope: 'mcp:superadmin',
      };
    }

    // partner
    return {
      kind: 'partner',
      authMethod: 'oauth',
      actorId: record.adminAccount.id,
      actorRole: record.adminAccount.role as
        'MASJID_OWNER' | 'MASJID_ADMIN' | 'MASJID_EDITOR',
      email: record.adminAccount.email,
      masjidId: record.adminAccount.masjidId!,
      masjidName: eligibility.masjid.name,
      masjidSlug: eligibility.masjid.slug,
      masjidTimezone: eligibility.masjid.timezone,
      masjidStatus: eligibility.masjid.status,
      permissions:
        ROLE_PERMISSIONS[
          record.adminAccount.role as keyof typeof ROLE_PERMISSIONS
        ] ?? [],
      scope: 'mcp:partner',
    };
  }

  async listConnections(adminAccountId: number) {
    const now = new Date();
    const tokens = await this.prisma.mcpOAuthToken.findMany({
      where: {
        adminAccountId,
        revokedAt: null,
        refreshExpiresAt: { gt: now },
      },
      select: {
        id: true,
        clientId: true,
        scope: true,
        createdAt: true,
        lastUsedAt: true,
        refreshExpiresAt: true,
        client: { select: { clientName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return tokens.map((t) => ({
      id: t.id,
      clientId: t.clientId,
      clientName: t.client.clientName,
      scope: t.scope,
      createdAt: t.createdAt,
      lastUsedAt: t.lastUsedAt,
      refreshExpiresAt: t.refreshExpiresAt,
    }));
  }

  async revokeConnection(
    tokenId: number,
    adminAccountId: number,
    actorRole: string,
    masjidId: number | null,
  ): Promise<void> {
    const now = new Date();
    const result = await this.prisma.mcpOAuthToken.updateMany({
      where: { id: tokenId, adminAccountId, revokedAt: null },
      data: { revokedAt: now },
    });
    if (result.count === 0) {
      throw new Error('Connection not found or already revoked');
    }
    await this.prisma.auditLog.create({
      data: {
        actorId: adminAccountId,
        actorRole,
        masjidId,
        action: 'MCP_OAUTH_TOKEN_REVOKED',
        resourceType: 'McpOAuthToken',
        resourceId: String(tokenId),
        afterJson: JSON.stringify({ via: 'mcp', revokedAt: now }),
      },
    });
  }
}
