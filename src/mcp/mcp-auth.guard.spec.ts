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
});
