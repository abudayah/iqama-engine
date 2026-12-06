import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import {
  McpDiscoveryController,
  McpOAuthController,
} from './mcp-oauth.controller';

function makeReq(
  headers: Record<string, string> = {},
  principal?: Record<string, unknown>,
): any {
  return {
    headers,
    protocol: 'https',
    get: (name: string) =>
      name.toLowerCase() === 'host' ? 'iqama.theisbc.ca' : undefined,
    principal,
  };
}

function makeRes(): any {
  return {
    setHeader: vi.fn(),
    redirect: vi.fn(),
  };
}

describe('McpOAuthController & McpDiscoveryController', () => {
  it('delegates discovery, registration, authorize redirect, approve, token (with Basic auth), and revoke', async () => {
    const oauth: any = {
      getAuthorizationServerMetadata: vi.fn().mockReturnValue({
        issuer: 'https://iqama.theisbc.ca/api/v1/mcp/oauth',
      }),
      getProtectedResourceMetadata: vi
        .fn()
        .mockReturnValue({ resource: 'https://iqama.theisbc.ca/api/v1/mcp' }),
      registerClient: vi.fn().mockResolvedValue({ client_id: 'mcp_1' }),
      validateAuthorizeParams: vi.fn().mockResolvedValue({
        clientId: 'mcp_1',
        clientName: 'Claude',
        redirectUri: 'https://claude.ai/api/mcp/auth_callback',
        redirectOrigin: 'https://claude.ai',
        codeChallenge: 'a'.repeat(43),
        codeChallengeMethod: 'S256',
        state: 's1',
        scope: 'mcp:superadmin',
        resource: 'https://iqama.theisbc.ca/api/v1/mcp',
      }),
      getAuthorizeInfo: vi.fn().mockResolvedValue({
        clientId: 'mcp_1',
        clientName: 'Claude',
        redirectOrigin: 'https://claude.ai',
        scope: 'mcp:superadmin',
        role: 'PLATFORM_ADMIN',
        masjid: {
          id: 1,
          slug: 'masjid-al-hidayah',
          name: 'Masjid al-Hidayah',
          timezone: 'America/Vancouver',
          status: 'ACTIVE',
        },
      }),
      approveAuthorization: vi.fn().mockResolvedValue({
        redirectUrl: 'https://claude.ai/api/mcp/auth_callback?code=c1&state=s1',
      }),
      exchangeToken: vi.fn().mockResolvedValue({ access_token: 'iqm_at_1' }),
      revokeToken: vi.fn().mockResolvedValue(undefined),
      listConnections: vi.fn().mockResolvedValue([]),
      revokeConnection: vi.fn().mockResolvedValue(undefined),
    };

    const controller = new McpOAuthController(oauth);
    const discovery = new McpDiscoveryController(oauth);
    const res = makeRes();

    expect(controller.authServerMetadata(makeReq(), res)).toHaveProperty(
      'issuer',
    );
    expect(controller.openIdConfig(makeReq(), res)).toHaveProperty('issuer');
    expect(discovery.protectedResourceNested(makeReq(), res)).toHaveProperty(
      'resource',
    );
    expect(discovery.protectedResourceRoot(makeReq(), res)).toHaveProperty(
      'resource',
    );
    expect(discovery.protectedResourcePath(makeReq(), res)).toHaveProperty(
      'resource',
    );
    expect(discovery.authServerRoot(makeReq(), res)).toHaveProperty('issuer');
    expect(discovery.authServerPath(makeReq(), res)).toHaveProperty('issuer');
    expect(res.setHeader).toHaveBeenCalledWith(
      'Access-Control-Allow-Origin',
      '*',
    );

    await controller.register({
      client_name: 'Claude',
      redirect_uris: ['https://claude.ai/api/mcp/auth_callback'],
    });
    expect(oauth.registerClient).toHaveBeenCalled();

    await controller.authorize({}, makeReq(), res);
    expect(res.redirect).toHaveBeenCalledWith(
      302,
      expect.stringContaining('/admin/mcp-authorize?client_id=mcp_1'),
    );

    // authorizeInfo now requires req with principal
    const superadminReq = makeReq(
      {},
      {
        actorId: 1,
        role: 'PLATFORM_ADMIN',
        masjidId: null,
        masjidStatus: null,
      },
    );
    const info = await controller.authorizeInfo(
      { client_id: 'mcp_1' },
      superadminReq,
    );
    expect(info.clientName).toBe('Claude');
    expect(info.scope).toBe('mcp:superadmin');
    expect(info.role).toBe('PLATFORM_ADMIN');

    await controller.approve(
      {
        client_id: 'mcp_1',
        redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
        code_challenge: 'a'.repeat(43),
        code_challenge_method: 'S256',
      },
      { principal: { actorId: 1 } } as any,
    );
    expect(oauth.approveAuthorization).toHaveBeenCalledWith(
      expect.objectContaining({ client_id: 'mcp_1' }),
      1,
    );

    const basic = Buffer.from('mcp_1:secret123').toString('base64');
    await controller.token(
      { grant_type: 'authorization_code', code: 'c1' },
      makeReq({ authorization: `Basic ${basic}` }),
    );
    expect(oauth.exchangeToken).toHaveBeenCalledWith({
      grant_type: 'authorization_code',
      code: 'c1',
      client_id: 'mcp_1',
      client_secret: 'secret123',
    });

    const revoked = await controller.revoke({ token: 'iqm_at_1' });
    expect(revoked).toEqual({ revoked: true });
    expect(oauth.revokeToken).toHaveBeenCalledWith('iqm_at_1');
  });

  it('authorizeInfo delegates to oauth.getAuthorizeInfo with actorId and returns full masjid metadata', async () => {
    const oauth: any = {
      getAuthorizeInfo: vi.fn().mockResolvedValue({
        clientId: 'mcp_1',
        clientName: 'Claude',
        redirectOrigin: 'https://claude.ai',
        scope: 'mcp:partner',
        role: 'MASJID_ADMIN',
        masjid: {
          id: 5,
          slug: 'east-masjid',
          name: 'East Masjid',
          timezone: 'America/Toronto',
          status: 'ACTIVE',
        },
      }),
    };
    const controller = new McpOAuthController(oauth);

    const partnerReq = makeReq(
      {},
      {
        actorId: 2,
        role: 'MASJID_ADMIN',
        masjidId: 5,
        masjidStatus: 'ACTIVE',
      },
    );
    const info = await controller.authorizeInfo(
      { client_id: 'mcp_1' },
      partnerReq,
    );
    expect(oauth.getAuthorizeInfo).toHaveBeenCalledWith(
      { client_id: 'mcp_1' },
      2,
    );
    expect(info.scope).toBe('mcp:partner');
    expect(info.role).toBe('MASJID_ADMIN');
    expect(info.masjid).toEqual({
      id: 5,
      slug: 'east-masjid',
      name: 'East Masjid',
      timezone: 'America/Toronto',
      status: 'ACTIVE',
    });
  });

  it('authorizeInfo propagates ForbiddenException for ineligible partner', async () => {
    const oauth: any = {
      getAuthorizeInfo: vi
        .fn()
        .mockRejectedValue(new ForbiddenException('Masjid is suspended')),
    };
    const controller = new McpOAuthController(oauth);

    const suspendedReq = makeReq(
      {},
      {
        actorId: 3,
        role: 'MASJID_OWNER',
        masjidId: 7,
        masjidStatus: 'SUSPENDED',
      },
    );
    await expect(
      controller.authorizeInfo({ client_id: 'mcp_1' }, suspendedReq),
    ).rejects.toThrow(ForbiddenException);
  });

  it('listConnections and revokeConnection delegate to service', async () => {
    const oauth: any = {
      listConnections: vi
        .fn()
        .mockResolvedValue([
          { id: 1, clientName: 'Claude', scope: 'mcp:partner' },
        ]),
      revokeConnection: vi.fn().mockResolvedValue(undefined),
    };
    const controller = new McpOAuthController(oauth);

    const req = makeReq(
      {},
      {
        actorId: 10,
        role: 'MASJID_OWNER',
        masjidId: 5,
        masjidStatus: 'ACTIVE',
      },
    );

    const list = await controller.listConnections(req as any);
    expect(list.connections).toHaveLength(1);
    expect(oauth.listConnections).toHaveBeenCalledWith(10);

    const revoked = await controller.revokeConnection(1, req as any);
    expect(revoked).toEqual({ revoked: true });
    expect(oauth.revokeConnection).toHaveBeenCalledWith(
      1,
      10,
      'MASJID_OWNER',
      5,
    );
  });
});
