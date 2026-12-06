import { ConfigService } from '@nestjs/config';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { describe, expect, it, vi } from 'vitest';
import { AdminSessionGuard } from '../auth/admin-session.guard';
import { PERMISSIONS_KEY } from '../auth/permissions.decorator';
import { PermissionsGuard } from '../auth/permissions.guard';
import { ROLES_KEY } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { PlatformMcpController } from './platform-mcp.controller';

describe('PlatformMcpController', () => {
  it('protects setup endpoint with AdminSessionGuard, RolesGuard, PermissionsGuard for PLATFORM_ADMIN', () => {
    const guards = Reflect.getMetadata(
      GUARDS_METADATA,
      PlatformMcpController,
    ) as unknown[];
    const roles = Reflect.getMetadata(ROLES_KEY, PlatformMcpController);
    const permissions = Reflect.getMetadata(
      PERMISSIONS_KEY,
      PlatformMcpController,
    );

    expect(guards).toEqual([AdminSessionGuard, RolesGuard, PermissionsGuard]);
    expect(roles).toEqual(['PLATFORM_ADMIN']);
    expect(permissions).toEqual(['platform:masjids:manage']);
  });

  it('reports unconfigured status without exposing secrets', () => {
    const config = {
      get: vi.fn().mockReturnValue(undefined),
    } as unknown as ConfigService;
    const controller = new PlatformMcpController(config);
    const info = controller.getSetupInfo();

    expect(info.configured).toBe(false);
    expect(info.tokenStatus).toBe('unconfigured');
    expect(info.endpointPath).toBe('/api/v1/mcp');
    expect(info.readTools.length).toBe(9);
    expect(info.writeTools.length).toBe(6);
    expect(info.prompts.length).toBe(4);
    expect(info.setupGuides.claudeCodeCommand).toContain(
      '<MCP_SUPERADMIN_TOKEN>',
    );
  });

  it('reports ready when MCP_SUPERADMIN_TOKEN is valid and distinct from ADMIN_PASSWORD', () => {
    const secret = 's'.repeat(48);
    const config = {
      get: vi.fn((k: string) =>
        k === 'MCP_SUPERADMIN_TOKEN'
          ? secret
          : k === 'ADMIN_PASSWORD'
            ? 'admin-pass-123456'
            : undefined,
      ),
    } as unknown as ConfigService;
    const controller = new PlatformMcpController(config);
    const info = controller.getSetupInfo();

    expect(info.configured).toBe(true);
    expect(info.tokenStatus).toBe('ready');
    expect(JSON.stringify(info)).not.toContain(secret);
    expect(JSON.stringify(info)).not.toContain('admin-pass-123456');
  });
});
