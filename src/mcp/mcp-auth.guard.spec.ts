import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import { isAdminRoute } from '../throttle/throttle.config';
import { getMcpTokenConfigStatus, McpAuthGuard } from './mcp-auth.guard';
import { McpController } from './mcp.controller';

const VALID_TOKEN = 'a'.repeat(32);

function makeConfig(values: Record<string, string | undefined>) {
  return {
    get: vi.fn((key: string) => values[key]),
  } as unknown as ConfigService;
}

function makeCtx(headers: Record<string, string | string[] | undefined>) {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ headers }),
    }),
  } as ExecutionContext;
}

describe('McpAuthGuard', () => {
  it('rejects with 401 when MCP_SUPERADMIN_TOKEN is unset', async () => {
    const config = makeConfig({});
    const guard = new McpAuthGuard(config);
    await expect(
      guard.canActivate(makeCtx({ authorization: `Bearer ${VALID_TOKEN}` })),
    ).rejects.toThrow(UnauthorizedException);
    expect(getMcpTokenConfigStatus(config)).toEqual({
      configured: false,
      status: 'unconfigured',
    });
  });

  it('rejects with 401 when MCP_SUPERADMIN_TOKEN is shorter than 32 chars', async () => {
    const shortToken = 'x'.repeat(31);
    const config = makeConfig({ MCP_SUPERADMIN_TOKEN: shortToken });
    const guard = new McpAuthGuard(config);
    await expect(
      guard.canActivate(makeCtx({ authorization: `Bearer ${shortToken}` })),
    ).rejects.toThrow(UnauthorizedException);
    expect(getMcpTokenConfigStatus(config)).toEqual({
      configured: false,
      status: 'too_short',
    });
  });

  it('rejects with 401 when MCP_SUPERADMIN_TOKEN matches ADMIN_PASSWORD', async () => {
    const config = makeConfig({
      MCP_SUPERADMIN_TOKEN: VALID_TOKEN,
      ADMIN_PASSWORD: VALID_TOKEN,
    });
    const guard = new McpAuthGuard(config);
    await expect(
      guard.canActivate(makeCtx({ authorization: `Bearer ${VALID_TOKEN}` })),
    ).rejects.toThrow(UnauthorizedException);
    expect(getMcpTokenConfigStatus(config)).toEqual({
      configured: false,
      status: 'matches_admin_password',
    });
  });

  it('rejects with 401 when incoming token is missing or invalid', async () => {
    const config = makeConfig({
      MCP_SUPERADMIN_TOKEN: VALID_TOKEN,
      ADMIN_PASSWORD: 'different-admin-password',
    });
    const guard = new McpAuthGuard(config);
    await expect(guard.canActivate(makeCtx({}))).rejects.toThrow(
      UnauthorizedException,
    );
    await expect(
      guard.canActivate(makeCtx({ authorization: 'Basic abc123' })),
    ).rejects.toThrow(UnauthorizedException);
    await expect(
      guard.canActivate(makeCtx({ authorization: `Bearer ${'b'.repeat(32)}` })),
    ).rejects.toThrow(UnauthorizedException);
    await expect(
      guard.canActivate(makeCtx({ 'x-api-key': 'wrong-key' })),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('accepts valid Authorization Bearer token (case-insensitive scheme and array header)', async () => {
    const config = makeConfig({
      MCP_SUPERADMIN_TOKEN: VALID_TOKEN,
      ADMIN_PASSWORD: 'different-admin-password',
    });
    const guard = new McpAuthGuard(config);

    await expect(
      guard.canActivate(makeCtx({ authorization: `Bearer ${VALID_TOKEN}` })),
    ).resolves.toBe(true);
    await expect(
      guard.canActivate(
        makeCtx({ authorization: [`bearer  ${VALID_TOKEN} `] }),
      ),
    ).resolves.toBe(true);
  });

  it('accepts valid x-api-key header', async () => {
    const config = makeConfig({
      MCP_SUPERADMIN_TOKEN: VALID_TOKEN,
    });
    const guard = new McpAuthGuard(config);

    await expect(
      guard.canActivate(makeCtx({ 'x-api-key': VALID_TOKEN })),
    ).resolves.toBe(true);
  });

  it('registers McpAuthGuard under isAdminRoute for strict throttling', () => {
    const ctx = (method: keyof McpController) =>
      ({
        getClass: () => McpController,
        getHandler: () => McpController.prototype[method],
      }) as unknown as ExecutionContext;

    expect(isAdminRoute(ctx('handlePost'))).toBe(true);
    expect(isAdminRoute(ctx('handleGet'))).toBe(true);
    expect(isAdminRoute(ctx('handleDelete'))).toBe(true);
  });

  it('OAuth access token attaches superadmin McpPrincipal to request', async () => {
    const configService: any = { get: vi.fn().mockReturnValue(undefined) };
    const superadminPrincipal = {
      kind: 'superadmin',
      authMethod: 'oauth',
      actorId: 1,
      actorRole: 'PLATFORM_ADMIN',
      email: 'imam@example.com',
      masjidId: 1,
      scope: 'mcp:superadmin',
    };
    const oauthService: any = {
      verifyAccessToken: vi
        .fn()
        .mockResolvedValueOnce(superadminPrincipal)
        .mockResolvedValueOnce(null),
    };
    const guard = new McpAuthGuard(configService, oauthService);
    const setHeader = vi.fn();
    const makeCtxFull = (authHeader?: string): any => {
      const request: Record<string, unknown> = {
        headers: authHeader ? { authorization: authHeader } : {},
        protocol: 'https',
        get: () => 'iqama.theisbc.ca',
      };
      return {
        ctx: {
          switchToHttp: () => ({
            getRequest: () => request,
            getResponse: () => ({ setHeader }),
          }),
        },
        request,
      };
    };

    const { ctx: ctx1, request: req1 } = makeCtxFull(
      'Bearer iqm_at_valid_token',
    );
    await expect(guard.canActivate(ctx1)).resolves.toBe(true);
    expect(req1['mcpPrincipal']).toMatchObject({
      kind: 'superadmin',
      email: 'imam@example.com',
    });

    const { ctx: ctx2 } = makeCtxFull();
    await expect(guard.canActivate(ctx2)).rejects.toThrow();
    expect(setHeader).toHaveBeenCalledWith(
      'WWW-Authenticate',
      expect.stringContaining(
        'resource_metadata="https://iqama.theisbc.ca/api/v1/mcp/.well-known/oauth-protected-resource"',
      ),
    );
  });

  it('static token attaches kind=superadmin principal with authMethod=static-token', async () => {
    const config = makeConfig({
      MCP_SUPERADMIN_TOKEN: VALID_TOKEN,
      ADMIN_PASSWORD: 'different-admin-password',
    });
    const guard = new McpAuthGuard(config);
    const request: Record<string, unknown> = {
      headers: { authorization: `Bearer ${VALID_TOKEN}` },
    };
    const ctx: any = {
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => undefined,
      }),
    };
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(request['mcpPrincipal']).toMatchObject({
      kind: 'superadmin',
      authMethod: 'static-token',
      actorId: null,
      actorRole: 'MCP_SUPERADMIN',
      email: null,
      masjidId: 1,
      scope: 'mcp:superadmin',
    });
  });

  it('OAuth partner token attaches kind=partner principal with masjidId and permissions', async () => {
    const configService: any = { get: vi.fn().mockReturnValue(undefined) };
    const partnerPrincipal = {
      kind: 'partner',
      authMethod: 'oauth',
      actorId: 20,
      actorRole: 'MASJID_ADMIN',
      email: 'admin@east.com',
      masjidId: 5,
      masjidName: 'East Masjid',
      masjidSlug: 'east-masjid',
      masjidTimezone: 'America/Toronto',
      masjidStatus: 'ACTIVE',
      permissions: ['masjid:overrides:write'],
      scope: 'mcp:partner',
    };
    const oauthService: any = {
      verifyAccessToken: vi.fn().mockResolvedValue(partnerPrincipal),
    };
    const guard = new McpAuthGuard(configService, oauthService);
    const request: Record<string, unknown> = {
      headers: { authorization: 'Bearer iqm_at_partner_token' },
      protocol: 'https',
      get: () => 'iqama.theisbc.ca',
    };
    const ctx: any = {
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => undefined,
      }),
    };
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(request['mcpPrincipal']).toMatchObject({
      kind: 'partner',
      masjidId: 5,
      permissions: expect.arrayContaining(['masjid:overrides:write']),
    });
  });
});
