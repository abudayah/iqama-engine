import { describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service';
import { hashPassword, sha256 } from './auth.crypto';

describe('AuthService', () => {
  const password = 'a-secure-test-password-123';
  const account = {
    id: 3,
    email: 'partner-admin@example.com',
    passwordHash: hashPassword(password),
    role: 'MASJID_ADMIN',
    masjidId: 23,
    isActive: true,
    masjid: {
      id: 23,
      slug: 'north-masjid',
      name: 'North Masjid',
      isActive: true,
    },
  };
  function setup() {
    const prisma: any = {
      adminAccount: {
        findUnique: vi.fn().mockResolvedValue(account),
        update: vi.fn().mockResolvedValue(account),
      },
      adminSession: {
        create: vi.fn().mockResolvedValue({ id: 1 }),
        deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
        findUnique: vi.fn(),
      },
      apiCredential: {
        findUnique: vi.fn(),
        update: vi.fn().mockResolvedValue(undefined),
      },
      $transaction: vi.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
    };
    return { prisma, service: new AuthService(prisma) };
  }
  it('creates an opaque session after a valid partner login', async () => {
    const { prisma, service } = setup();
    const result = await service.login(' Partner-Admin@Example.com ', password);
    expect(result.account.masjidId).toBe(23);
    expect(result.token).toBeTruthy();
    expect(result.csrf).toBeTruthy();
    expect(prisma.adminSession.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          adminId: 3,
          tokenHash: expect.any(String),
          csrfHash: expect.any(String),
          expiresAt: expect.any(Date),
        }),
      }),
    );
    expect(prisma.adminAccount.update).toHaveBeenCalledWith({
      where: { id: 3 },
      data: { lastLoginAt: expect.any(Date) },
    });
  });
  it('does not reveal whether an email exists', async () => {
    const { prisma, service } = setup();
    prisma.adminAccount.findUnique.mockResolvedValue(null);
    await expect(service.login('missing@example.com', 'wrong')).rejects.toThrow(
      'Invalid email or password',
    );
  });
  it('rejects inactive admins and admins of inactive masjids', async () => {
    const { prisma, service } = setup();
    prisma.adminAccount.findUnique.mockResolvedValue({
      ...account,
      isActive: false,
    });
    await expect(service.login(account.email, password)).rejects.toThrow(
      'Invalid email or password',
    );
    prisma.adminAccount.findUnique.mockResolvedValue({
      ...account,
      masjid: { ...account.masjid, isActive: false },
    });
    await expect(service.login(account.email, password)).rejects.toThrow(
      'Invalid email or password',
    );
  });
  it('authenticates and revokes sessions by digest, never by raw token', async () => {
    const { prisma, service } = setup();
    const token = 'opaque-session-token';
    prisma.adminSession.findUnique.mockResolvedValue({
      csrfHash: sha256('csrf-value'),
      expiresAt: new Date(Date.now() + 60_000),
      admin: account,
    });
    const principal = await service.authenticateSession(token);
    expect(prisma.adminSession.findUnique).toHaveBeenCalledWith({
      where: { tokenHash: sha256(token) },
      include: { admin: { include: { masjid: true } } },
    });
    expect(principal?.masjidId).toBe(23);
    await service.logout(token);
    expect(prisma.adminSession.deleteMany).toHaveBeenCalledWith({
      where: { tokenHash: sha256(token) },
    });
  });
  it('rejects expired and disabled sessions', async () => {
    const { prisma, service } = setup();
    prisma.adminSession.findUnique.mockResolvedValue({
      expiresAt: new Date(0),
      admin: account,
    });
    await expect(service.authenticateSession('expired')).resolves.toBeNull();
    prisma.adminSession.findUnique.mockResolvedValue({
      expiresAt: new Date(Date.now() + 60_000),
      admin: { ...account, isActive: false },
    });
    await expect(service.authenticateSession('disabled')).resolves.toBeNull();
  });
  it('authenticates only active, non-expired API credentials and records last use', async () => {
    const { prisma, service } = setup();
    prisma.apiCredential.findUnique.mockResolvedValue({
      id: 7,
      keyHash: sha256('partner-key'),
      name: 'display',
      createdBy: 3,
      masjidId: 23,
      scopes: JSON.stringify(['schedule:read']),
      revokedAt: null,
      expiresAt: null,
      masjid: { isActive: true, status: 'ACTIVE' },
    });
    const principal = await service.authenticateApiKey('partner-key');
    expect(principal?.masjidId).toBe(23);
    expect(prisma.apiCredential.update).toHaveBeenCalledWith({
      where: { id: 7 },
      data: { lastUsedAt: expect.any(Date) },
    });
    prisma.apiCredential.findUnique.mockResolvedValue({
      revokedAt: new Date(),
      masjid: { isActive: true },
    });
    await expect(service.authenticateApiKey('revoked')).resolves.toBeNull();
  });
  it('rejects password login for passwordless Google accounts', async () => {
    const { prisma, service } = setup();
    prisma.adminAccount.findUnique.mockResolvedValue({
      ...account,
      passwordHash: null,
    });
    await expect(service.login(account.email, password)).rejects.toThrow(
      'Invalid email or password',
    );
  });
  it('blocks sessions for suspended masjids while allowing pending approval sessions', async () => {
    const { prisma, service } = setup();
    prisma.adminSession.findUnique.mockResolvedValue({
      expiresAt: new Date(Date.now() + 60_000),
      admin: {
        ...account,
        masjid: { ...account.masjid, status: 'PENDING_APPROVAL' },
      },
    });
    await expect(service.authenticateSession('pending')).resolves.toMatchObject(
      { masjidId: 23 },
    );
    prisma.adminSession.findUnique.mockResolvedValue({
      expiresAt: new Date(Date.now() + 60_000),
      admin: { ...account, masjid: { ...account.masjid, status: 'SUSPENDED' } },
    });
    await expect(service.authenticateSession('suspended')).resolves.toBeNull();
  });
  it('rejects API credentials belonging to pending or suspended masjids', async () => {
    const { prisma, service } = setup();
    prisma.apiCredential.findUnique.mockResolvedValue({
      id: 8,
      revokedAt: null,
      expiresAt: null,
      masjid: { isActive: true, status: 'PENDING_APPROVAL' },
    });
    await expect(service.authenticateApiKey('pending-key')).resolves.toBeNull();
  });

  it('registers a new PENDING_USER account and rejects duplicate emails with 409', async () => {
    const { prisma, service } = setup();
    prisma.adminAccount.findUnique.mockResolvedValueOnce(null);
    prisma.adminAccount.create = vi.fn().mockResolvedValue({
      id: 12,
      email: 'imam@masjid.ca',
      displayName: 'Bilal Ahmad',
      avatarUrl: null,
      role: 'PENDING_USER',
      masjidId: null,
      masjid: null,
    });
    const res = await service.register(
      '  Bilal Ahmad  ',
      'IMAM@Masjid.ca',
      'strongpassword123',
    );
    expect(res.onboardingRequired).toBe(true);
    expect(res.account.role).toBe('PENDING_USER');
    expect(res.account.masjidId).toBeNull();

    prisma.adminAccount.findUnique.mockResolvedValueOnce({ id: 12 });
    await expect(
      service.register('Bilal Ahmad', 'imam@masjid.ca', 'strongpassword123'),
    ).rejects.toThrow('An account with this email already exists');
  });
});
