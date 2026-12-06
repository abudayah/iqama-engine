import { describe, expect, it, vi, afterEach } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { GoogleAuthService } from './google-auth.service';

function setup() {
  const prisma: any = {
    authIdentity: { findUnique: vi.fn().mockResolvedValue(null), create: vi.fn() },
    adminAccount: { findUnique: vi.fn().mockResolvedValue(null), create: vi.fn().mockResolvedValue({ id: 7 }) },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn((ops: unknown[]) => Promise.all(ops)),
  };
  const auth: any = { createSessionForAccount: vi.fn().mockResolvedValue({ token: 'session' }) };
  const service = new GoogleAuthService(prisma, auth);
  vi.spyOn(service as any, 'verifyIdToken').mockResolvedValue({
    sub: 'google-subject-1',
    email: 'person@example.com',
    email_verified: true,
    name: 'New Person',
    picture: 'https://example.com/avatar.png',
  });
  return { service, prisma, auth };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('GoogleAuthService', () => {
  it('rejects new accounts when self-service sign-up is disabled', async () => {
    vi.stubEnv('ALLOW_GOOGLE_SIGNUP', 'false');
    const { service } = setup();
    await expect(service.signIn('verified-token')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('creates a pending user and Google identity when sign-up is enabled', async () => {
    vi.stubEnv('ALLOW_GOOGLE_SIGNUP', 'true');
    const { service, prisma, auth } = setup();
    await service.signIn('verified-token');
    expect(prisma.adminAccount.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        email: 'person@example.com',
        role: 'PENDING_USER',
        passwordHash: null,
        identities: { create: expect.objectContaining({ provider: 'google', providerUserId: 'google-subject-1' }) },
      }),
    });
    expect(auth.createSessionForAccount).toHaveBeenCalledWith(7);
  });

  it('signs in an already linked Google identity without creating another account', async () => {
    const { service, prisma, auth } = setup();
    prisma.authIdentity.findUnique.mockResolvedValue({ adminAccountId: 12 });
    await service.signIn('verified-token');
    expect(auth.createSessionForAccount).toHaveBeenCalledWith(12);
    expect(prisma.adminAccount.create).not.toHaveBeenCalled();
  });
});
