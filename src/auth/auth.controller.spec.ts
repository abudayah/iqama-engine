import { describe, expect, it, vi } from 'vitest';
import { AuthController } from './auth.controller';
describe('AuthController', () => {
  it('sets HttpOnly session and CSRF cookies on login', async () => {
    const auth: any = {
      login: vi
        .fn()
        .mockResolvedValue({
          token: 'opaque',
          csrf: 'csrf',
          expiresAt: new Date('2027-01-01'),
          account: { id: 1, role: 'PLATFORM_ADMIN' },
        }),
    };
    const controller = new AuthController(auth, { signIn: vi.fn() } as any);
    const res: any = { setHeader: vi.fn() };
    const result = await controller.login(
      { email: 'admin@example.com', password: 'long-password' } as any,
      res,
    );
    expect(result.account.id).toBe(1);
    const cookies = res.setHeader.mock.calls[0][1] as string[];
    expect(cookies[0]).toContain('HttpOnly');
    expect(cookies[1]).toContain('iqama_csrf');
  });
  it('logs out the current session and expires both cookies', async () => {
    const auth: any = { logout: vi.fn().mockResolvedValue(undefined) };
    const controller = new AuthController(auth);
    const req: any = { headers: { cookie: 'iqama_session=opaque' } };
    const res: any = { setHeader: vi.fn() };
    await controller.logout(req, res);
    expect(auth.logout).toHaveBeenCalledWith('opaque');
    expect(res.setHeader.mock.calls[0][1][0]).toContain('Max-Age=0');
  });
  it('returns the principal for the current session', () => {
    const controller = new AuthController({} as any, {} as any);
    const principal = {
      actorId: 1,
      email: 'admin@example.com',
      role: 'PLATFORM_ADMIN',
      masjidId: null,
    };
    expect(controller.me({ principal } as any)).toBe(principal);
  });
});
