import { describe, expect, it, vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { PermissionsGuard } from './permissions.guard';

function context(role?: string) {
  const handler = {};
  const controller = {};
  return {
    getHandler: () => handler,
    getClass: () => controller,
    switchToHttp: () => ({
      getRequest: () => ({ principal: role ? { role } : undefined }),
    }),
    handler,
    controller,
  } as any;
}

describe('PermissionsGuard', () => {
  it('allows a role when it has every required permission', () => {
    const ctx = context('MASJID_OWNER');
    const reflector = { getAllAndOverride: vi.fn().mockReturnValue(['masjid:staff:manage']) };
    expect(new PermissionsGuard(reflector as any).canActivate(ctx)).toBe(true);
  });

  it('rejects a role missing a required permission', () => {
    const ctx = context('MASJID_EDITOR');
    const reflector = { getAllAndOverride: vi.fn().mockReturnValue(['masjid:profile:write']) };
    expect(() => new PermissionsGuard(reflector as any).canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('rejects a missing principal when permissions are required', () => {
    const ctx = context();
    const reflector = { getAllAndOverride: vi.fn().mockReturnValue(['platform:masjids:manage']) };
    expect(() => new PermissionsGuard(reflector as any).canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('allows routes without permission metadata', () => {
    const reflector = { getAllAndOverride: vi.fn().mockReturnValue(undefined) };
    expect(new PermissionsGuard(reflector as any).canActivate(context())).toBe(true);
  });
});
