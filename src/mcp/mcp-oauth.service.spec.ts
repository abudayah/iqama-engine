import { describe, expect, it, vi } from 'vitest';
import { createHash } from 'crypto';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  isAllowedRedirectUri,
  McpOAuthService,
  redirectUriMatches,
} from './mcp-oauth.service';
import { McpAuthGuard } from './mcp-auth.guard';

function sha256Base64Url(v: string) {
  return createHash('sha256').update(v).digest('base64url');
}

describe('MCP OAuth redirect URI validation', () => {
  it('allows Claude.ai callbacks and loopback URLs, and rejects untrusted origins', () => {
    expect(
      isAllowedRedirectUri('https://claude.ai/api/mcp/auth_callback'),
    ).toBe(true);
    expect(
      isAllowedRedirectUri('https://claude.com/api/mcp/auth_callback'),
    ).toBe(true);
    expect(isAllowedRedirectUri('http://127.0.0.1:43210/callback')).toBe(true);
    expect(isAllowedRedirectUri('http://localhost:8080/oauth/callback')).toBe(
      true,
    );
    expect(isAllowedRedirectUri('https://evil.example.com/callback')).toBe(
      false,
    );
    expect(isAllowedRedirectUri('http://claude.ai/api/mcp/auth_callback')).toBe(
      false,
    );
    expect(
      isAllowedRedirectUri('https://claude.ai/api/mcp/auth_callback#frag'),
    ).toBe(false);
  });

  it('matches loopback URIs port-agnostically per RFC 8252', () => {
    expect(
      redirectUriMatches(
        ['http://127.0.0.1:1234/callback'],
        'http://127.0.0.1:56789/callback',
      ),
    ).toBe(true);
    expect(
      redirectUriMatches(
        ['https://claude.ai/api/mcp/auth_callback'],
        'https://claude.ai/other',
      ),
    ).toBe(false);
  });
});

describe('McpOAuthService full OAuth 2.1 PKCE flow', () => {
  it('registers a client, approves an auth code, exchanges PKCE code for tokens, and rotates refresh token', async () => {
    const clients = new Map<string, any>();
    const codes = new Map<string, any>();
    const tokens = new Map<string, any>();

    const tx = {
      mcpOAuthCode: {
        create: vi.fn(({ data }) => {
          const rec = { id: 1, usedAt: null, ...data };
          codes.set(data.codeHash, rec);
          return Promise.resolve(rec);
        }),
        findUnique: vi.fn(({ where }) => {
          const rec = codes.get(where.codeHash);
          if (!rec) return Promise.resolve(null);
          return Promise.resolve({
            ...rec,
            adminAccount: {
              id: 1,
              email: 'imam@example.com',
              role: 'PLATFORM_ADMIN',
              isActive: true,
            },
          });
        }),
        updateMany: vi.fn(({ where, data }) => {
          let count = 0;
          for (const rec of codes.values()) {
            if (rec.id === where.id && rec.usedAt === null) {
              rec.usedAt = data.usedAt;
              count++;
            }
          }
          return Promise.resolve({ count });
        }),
      },
      mcpOAuthToken: {
        create: vi.fn(({ data }) => {
          const rec = { id: tokens.size + 1, revokedAt: null, ...data };
          tokens.set(data.accessTokenHash, rec);
          tokens.set(data.refreshTokenHash, rec);
          return Promise.resolve(rec);
        }),
        findUnique: vi.fn(({ where }) => {
          const rec =
            (where.accessTokenHash && tokens.get(where.accessTokenHash)) ||
            (where.refreshTokenHash && tokens.get(where.refreshTokenHash)) ||
            null;
          if (!rec) return Promise.resolve(null);
          return Promise.resolve({
            ...rec,
            client: clients.get(rec.clientId),
            adminAccount: {
              id: 1,
              email: 'imam@example.com',
              role: 'PLATFORM_ADMIN',
              isActive: true,
            },
          });
        }),
        updateMany: vi.fn(({ where, data }) => {
          let count = 0;
          for (const rec of new Set(tokens.values())) {
            if (rec.id === where.id && rec.revokedAt === null) {
              rec.revokedAt = data.revokedAt;
              count++;
            }
          }
          return Promise.resolve({ count });
        }),
        update: vi.fn().mockResolvedValue({}),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: 1 }),
      },
    };

    const prisma: any = {
      mcpOAuthClient: {
        create: vi.fn(({ data }) => {
          clients.set(data.clientId, data);
          return Promise.resolve(data);
        }),
        findUnique: vi.fn(({ where }) =>
          Promise.resolve(clients.get(where.clientId) ?? null),
        ),
      },
      adminAccount: {
        findUnique: vi.fn().mockResolvedValue({
          id: 1,
          email: 'imam@example.com',
          role: 'PLATFORM_ADMIN',
          isActive: true,
        }),
      },
      mcpOAuthCode: tx.mcpOAuthCode,
      mcpOAuthToken: tx.mcpOAuthToken,
      auditLog: tx.auditLog,
      $transaction: vi.fn((arg: unknown) =>
        typeof arg === 'function'
          ? arg(tx)
          : Promise.all(arg as Promise<unknown>[]),
      ),
    };

    const service = new McpOAuthService(prisma);

    // 1. Dynamic client registration
    const reg = await service.registerClient({
      client_name: 'Claude',
      redirect_uris: ['https://claude.ai/api/mcp/auth_callback'],
    });
    expect(reg.client_id).toMatch(/^mcp_/);
    expect(reg.token_endpoint_auth_method).toBe('none');

    // 2. Approve authorization with PKCE S256
    const verifier = 'a'.repeat(64);
    const challenge = sha256Base64Url(verifier);
    const { redirectUrl } = await service.approveAuthorization(
      {
        client_id: reg.client_id,
        redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
        code_challenge: challenge,
        code_challenge_method: 'S256',
        state: 'xyz-state',
      },
      1,
    );
    const cb = new URL(redirectUrl);
    expect(cb.origin + cb.pathname).toBe(
      'https://claude.ai/api/mcp/auth_callback',
    );
    expect(cb.searchParams.get('state')).toBe('xyz-state');
    const code = cb.searchParams.get('code')!;
    expect(code).toBeTruthy();

    // 3. Wrong PKCE verifier is rejected
    await expect(
      service.exchangeToken({
        grant_type: 'authorization_code',
        code,
        redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
        client_id: reg.client_id,
        code_verifier: 'wrong-verifier',
      }),
    ).rejects.toThrow();

    // 4. Correct PKCE verifier returns access + refresh tokens
    const issued = await service.exchangeToken({
      grant_type: 'authorization_code',
      code,
      redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
      client_id: reg.client_id,
      code_verifier: verifier,
    });
    expect(issued.token_type).toBe('Bearer');
    expect(issued.access_token).toMatch(/^iqm_at_/);
    expect(issued.refresh_token).toMatch(/^iqm_rt_/);

    // 5. Replaying the same authorization code fails
    await expect(
      service.exchangeToken({
        grant_type: 'authorization_code',
        code,
        redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
        client_id: reg.client_id,
        code_verifier: verifier,
      }),
    ).rejects.toThrow();

    // 6. Verify access token
    const verified = await service.verifyAccessToken(issued.access_token);
    expect(verified?.email).toBe('imam@example.com');

    // 7. Refresh token rotates cleanly and invalidates old refresh token
    const refreshed = await service.exchangeToken({
      grant_type: 'refresh_token',
      refresh_token: issued.refresh_token,
      client_id: reg.client_id,
    });
    expect(refreshed.access_token).not.toBe(issued.access_token);
    expect(refreshed.refresh_token).not.toBe(issued.refresh_token);

    await expect(
      service.exchangeToken({
        grant_type: 'refresh_token',
        refresh_token: issued.refresh_token,
        client_id: reg.client_id,
      }),
    ).rejects.toThrow();
  });

  it('rejects non-S256 PKCE and PENDING_USER during approval', async () => {
    const masjid = {
      id: 5,
      slug: 'east-masjid',
      name: 'East Masjid',
      timezone: 'America/Vancouver',
      status: 'ACTIVE',
      isActive: true,
    };
    const prisma: any = {
      mcpOAuthClient: {
        findUnique: vi.fn().mockResolvedValue({
          clientId: 'mcp_1',
          clientName: 'Claude',
          redirectUris: JSON.stringify([
            'https://claude.ai/api/mcp/auth_callback',
          ]),
        }),
      },
      adminAccount: {
        findUnique: vi.fn().mockResolvedValue({
          id: 99,
          email: 'pending@example.com',
          role: 'PENDING_USER',
          isActive: true,
          masjidId: null,
          masjid: null,
        }),
      },
      $transaction: vi.fn(),
    };
    const service = new McpOAuthService(prisma);

    // non-S256 PKCE rejected
    await expect(
      service.validateAuthorizeParams({
        response_type: 'code',
        client_id: 'mcp_1',
        redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
        code_challenge: 'a'.repeat(43),
        code_challenge_method: 'plain',
      }),
    ).rejects.toThrow(BadRequestException);

    // PENDING_USER is rejected
    await expect(
      service.approveAuthorization(
        {
          client_id: 'mcp_1',
          redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
          code_challenge: 'a'.repeat(43),
          code_challenge_method: 'S256',
        },
        99,
      ),
    ).rejects.toThrow(ForbiddenException);

    // MASJID_EDITOR with active masjid is now allowed
    prisma.adminAccount.findUnique.mockResolvedValue({
      id: 2,
      email: 'editor@example.com',
      role: 'MASJID_EDITOR',
      isActive: true,
      masjidId: 5,
      masjid,
    });
    prisma.$transaction.mockImplementation((ops: unknown[]) =>
      Promise.all(ops),
    );
    // $transaction items: McpOAuthCode.create and auditLog.create
    prisma.mcpOAuthCode = { create: vi.fn().mockResolvedValue({}) };
    prisma.auditLog = { create: vi.fn().mockResolvedValue({}) };
    // Use $transaction array form
    prisma.$transaction.mockImplementation((arg: unknown) =>
      typeof arg === 'function'
        ? arg({
            mcpOAuthCode: { create: vi.fn().mockResolvedValue({}) },
            auditLog: { create: vi.fn().mockResolvedValue({}) },
          })
        : Promise.all(arg as Promise<unknown>[]),
    );

    const result = await service.approveAuthorization(
      {
        client_id: 'mcp_1',
        redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
        code_challenge: 'a'.repeat(43),
        code_challenge_method: 'S256',
      },
      2,
    );
    expect(result.redirectUrl).toContain(
      'https://claude.ai/api/mcp/auth_callback',
    );
  });

  it('partner MASJID_OWNER can authorize and gets mcp:partner scope; SUSPENDED masjid is rejected', async () => {
    const activeMasjid = {
      id: 10,
      slug: 'north-masjid',
      name: 'North Masjid',
      timezone: 'America/Vancouver',
      status: 'ACTIVE',
      isActive: true,
    };
    const suspendedMasjid = { ...activeMasjid, status: 'SUSPENDED' };

    const makePartnerPrisma = (masjid: typeof activeMasjid) => ({
      mcpOAuthClient: {
        findUnique: vi.fn().mockResolvedValue({
          clientId: 'mcp_2',
          clientName: 'Claude',
          redirectUris: JSON.stringify([
            'https://claude.ai/api/mcp/auth_callback',
          ]),
        }),
      },
      adminAccount: {
        findUnique: vi.fn().mockResolvedValue({
          id: 20,
          email: 'owner@north.com',
          role: 'MASJID_OWNER',
          isActive: true,
          masjidId: 10,
          masjid,
        }),
      },
      mcpOAuthCode: { create: vi.fn().mockResolvedValue({}) },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
      $transaction: vi.fn().mockImplementation((arg: unknown) =>
        Array.isArray(arg)
          ? Promise.all(arg)
          : (arg as (tx: unknown) => Promise<unknown>)({
              mcpOAuthCode: { create: vi.fn().mockResolvedValue({}) },
              auditLog: { create: vi.fn().mockResolvedValue({}) },
            }),
      ),
    });

    // Active masjid: approval succeeds with mcp:partner scope
    const activePrisma = makePartnerPrisma(activeMasjid);
    const activeService = new McpOAuthService(activePrisma as any);
    const { redirectUrl } = await activeService.approveAuthorization(
      {
        client_id: 'mcp_2',
        redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
        code_challenge: 'a'.repeat(43),
        code_challenge_method: 'S256',
      },
      20,
    );
    expect(redirectUrl).toContain('code=');
    // scope stored in DB call should be mcp:partner
    const codeCreateCall = activePrisma.mcpOAuthCode.create.mock.calls[0][0];
    expect(codeCreateCall.data.scope).toBe('mcp:partner');

    // Suspended masjid: approval rejected
    const suspendedPrisma = makePartnerPrisma(suspendedMasjid);
    const suspendedService = new McpOAuthService(suspendedPrisma as any);
    await expect(
      suspendedService.approveAuthorization(
        {
          client_id: 'mcp_2',
          redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
          code_challenge: 'a'.repeat(43),
          code_challenge_method: 'S256',
        },
        20,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('verifyAccessToken returns McpPrincipal with kind=partner for partner OAuth tokens', async () => {
    const masjid = {
      id: 5,
      slug: 'east-masjid',
      name: 'East Masjid',
      timezone: 'America/Toronto',
      status: 'ACTIVE',
      isActive: true,
    };
    const prisma: any = {
      mcpOAuthToken: {
        findUnique: vi.fn().mockResolvedValue({
          id: 7,
          revokedAt: null,
          accessExpiresAt: new Date(Date.now() + 3600_000),
          clientId: 'mcp_3',
          adminAccount: {
            id: 30,
            email: 'admin@east.com',
            role: 'MASJID_ADMIN',
            isActive: true,
            masjidId: 5,
            masjid,
          },
        }),
        update: vi.fn().mockResolvedValue({}),
      },
    };
    const service = new McpOAuthService(prisma);
    const principal = await service.verifyAccessToken('iqm_at_partner_token');
    expect(principal).not.toBeNull();
    expect(principal!.kind).toBe('partner');
    if (principal!.kind === 'partner') {
      expect(principal.masjidId).toBe(5);
      expect(principal.masjidTimezone).toBe('America/Toronto');
      expect(principal.email).toBe('admin@east.com');
      expect(principal.scope).toBe('mcp:partner');
      expect(principal.permissions).toContain('masjid:overrides:write');
    }
  });

  it('verifyAccessToken returns null for SUSPENDED masjid (immediate revocation)', async () => {
    const prisma: any = {
      mcpOAuthToken: {
        findUnique: vi.fn().mockResolvedValue({
          id: 8,
          revokedAt: null,
          accessExpiresAt: new Date(Date.now() + 3600_000),
          clientId: 'mcp_4',
          adminAccount: {
            id: 40,
            email: 'owner@suspended.com',
            role: 'MASJID_OWNER',
            isActive: true,
            masjidId: 99,
            masjid: {
              id: 99,
              slug: 'suspended-masjid',
              name: 'Suspended Masjid',
              timezone: 'America/Vancouver',
              status: 'SUSPENDED',
              isActive: true,
            },
          },
        }),
        update: vi.fn().mockResolvedValue({}),
      },
    };
    const service = new McpOAuthService(prisma);
    const result = await service.verifyAccessToken('iqm_at_suspended_token');
    expect(result).toBeNull();
  });

  it('listConnections returns only own tokens; revokeConnection writes AuditLog', async () => {
    const now = new Date();
    const prisma: any = {
      mcpOAuthToken: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 1,
            clientId: 'mcp_1',
            scope: 'mcp:partner',
            createdAt: now,
            lastUsedAt: now,
            refreshExpiresAt: new Date(now.getTime() + 86400_000),
            client: { clientName: 'Claude' },
          },
        ]),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
    };
    const service = new McpOAuthService(prisma);

    const connections = await service.listConnections(42);
    expect(connections).toHaveLength(1);
    expect(connections[0].clientName).toBe('Claude');
    expect(prisma.mcpOAuthToken.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ adminAccountId: 42 }),
      }),
    );

    await service.revokeConnection(1, 42, 'MASJID_OWNER', 5);
    expect(prisma.mcpOAuthToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 1, adminAccountId: 42, revokedAt: null },
      }),
    );
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'MCP_OAUTH_TOKEN_REVOKED',
          actorId: 42,
        }),
      }),
    );
  });

  it('McpAuthGuard accepts OAuth access tokens and sets WWW-Authenticate on 401', async () => {
    const configService: any = { get: vi.fn().mockReturnValue(undefined) };
    const oauthService: any = {
      verifyAccessToken: vi
        .fn()
        .mockResolvedValueOnce({ adminAccountId: 1, email: 'imam@example.com' })
        .mockResolvedValueOnce(null),
    };
    const guard = new McpAuthGuard(configService, oauthService);
    const setHeader = vi.fn();
    const makeCtx = (authHeader?: string): any => ({
      switchToHttp: () => ({
        getRequest: () => ({
          headers: authHeader ? { authorization: authHeader } : {},
          protocol: 'https',
          get: () => 'iqama.theisbc.ca',
        }),
        getResponse: () => ({ setHeader }),
      }),
    });

    await expect(
      guard.canActivate(makeCtx('Bearer iqm_at_valid_token')),
    ).resolves.toBe(true);

    await expect(guard.canActivate(makeCtx())).rejects.toThrow();
    expect(setHeader).toHaveBeenCalledWith(
      'WWW-Authenticate',
      expect.stringContaining(
        'resource_metadata="https://iqama.theisbc.ca/api/v1/mcp/.well-known/oauth-protected-resource"',
      ),
    );
  });
});
