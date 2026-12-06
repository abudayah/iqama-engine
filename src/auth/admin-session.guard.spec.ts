import { describe, expect, it, vi } from 'vitest';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { AdminSessionGuard } from './admin-session.guard';
import { sha256 } from './auth.crypto';

function ctx(request: any) {
  return { switchToHttp: () => ({ getRequest: () => request }) } as any;
}
describe('AdminSessionGuard', () => {
  const principal = {
    actorId: 2,
    email: 'admin@example.com',
    role: 'MASJID_ADMIN' as const,
    masjidId: 8,
    authType: 'session' as const,
    scopes: ['admin:read', 'admin:write'],
    csrfHash: sha256('csrf'),
  };
  it('sets the authenticated principal for a valid session', async () => {
    const auth: any = {
      authenticateSession: vi.fn().mockResolvedValue(principal),
    };
    const guard = new AdminSessionGuard(auth);
    const req: any = {
      method: 'GET',
      headers: { cookie: 'iqama_session=token' },
    };
    await expect(guard.canActivate(ctx(req))).resolves.toBe(true);
    expect(req.principal).toMatchObject({
      actorId: 2,
      email: 'admin@example.com',
      role: 'MASJID_ADMIN',
      masjidId: 8,
      authType: 'session',
      scopes: ['admin:read', 'admin:write'],
    });
  });
  it('requires CSRF on state-changing requests', async () => {
    const guard = new AdminSessionGuard({
      authenticateSession: vi.fn().mockResolvedValue(principal),
    } as any);
    const req: any = {
      method: 'POST',
      headers: { cookie: 'iqama_session=token' },
    };
    await expect(guard.canActivate(ctx(req))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    req.headers['x-csrf-token'] = 'csrf';
    await expect(guard.canActivate(ctx(req))).resolves.toBe(true);
  });
  it('rejects missing and invalid sessions', async () => {
    const guard = new AdminSessionGuard({
      authenticateSession: vi.fn().mockResolvedValue(null),
    } as any);
    await expect(
      guard.canActivate(ctx({ method: 'GET', headers: {} })),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(
      guard.canActivate(
        ctx({ method: 'GET', headers: { cookie: 'iqama_session=bad' } }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(
      guard.canActivate(
        ctx({ method: 'GET', headers: { cookie: 'iqama_session=%E0%A4%A' } }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
