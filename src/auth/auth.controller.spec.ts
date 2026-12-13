import { describe, expect, it, vi } from 'vitest';
import { AuthController } from './auth.controller';
describe('AuthController', () => {
  it('sets HttpOnly session and CSRF cookies on login', async () => {
    const auth: any = {
      login: vi.fn().mockResolvedValue({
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

  it('registers a new PENDING_USER, sets session and CSRF cookies, and returns LoginResponse', async () => {
    const auth: any = {
      register: vi.fn().mockResolvedValue({
        token: 'reg-token',
        csrf: 'reg-csrf',
        expiresAt: new Date('2026-12-31T00:00:00.000Z'),
        onboardingRequired: true,
        account: {
          id: 12,
          email: 'imam@masjid.ca',
          displayName: 'Bilal Ahmad',
          avatarUrl: null,
          role: 'PENDING_USER',
          masjidId: null,
          permissions: [],
          masjid: null,
        },
      }),
    };
    const controller = new AuthController(
      auth,
      { signIn: vi.fn() } as any,
      { verify: vi.fn().mockResolvedValue(undefined) } as any,
    );
    const res: any = { setHeader: vi.fn() };
    const result = await controller.register(
      {
        displayName: 'Bilal Ahmad',
        email: 'imam@masjid.ca',
        password: 'strongpassword123',
        turnstileToken: 'cf-token',
      } as any,
      { ip: '127.0.0.1' } as any,
      res,
    );

    expect(auth.register).toHaveBeenCalledWith(
      'Bilal Ahmad',
      'imam@masjid.ca',
      'strongpassword123',
    );
    expect(result.onboardingRequired).toBe(true);
    expect(result.account.role).toBe('PENDING_USER');
    const cookies = res.setHeader.mock.calls[0][1] as string[];
    expect(cookies[0]).toContain('iqama_session=');
    expect(cookies[0]).toContain('HttpOnly');
    expect(cookies[1]).toContain('iqama_csrf=');
  });
});
