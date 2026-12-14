import { describe, expect, it, vi } from 'vitest';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PlatformService } from './platform.service';

function setup() {
  const masjid = {
    id: 4,
    slug: 'east-masjid',
    name: 'East Masjid',
    isActive: true,
    latitude: 49,
    longitude: -123,
    timezone: 'America/Vancouver',
  };
  const admin = {
    id: 8,
    email: 'east-admin@example.com',
    role: 'MASJID_ADMIN',
    masjidId: 4,
    isActive: true,
  };
  const credential = {
    id: 9,
    name: 'display',
    masjidId: 4,
    keyPrefix: 'abc',
    revokedAt: null,
  };
  const tx: any = {
    masjid: { create: vi.fn().mockResolvedValue(masjid) },
    adminAccount: { create: vi.fn().mockResolvedValue(admin) },
    iqamaRuleVersion: { create: vi.fn().mockResolvedValue({ id: 1 }) },
    apiCredential: { create: vi.fn().mockResolvedValue(credential) },
    auditLog: { create: vi.fn().mockResolvedValue({ id: 1 }) },
  };
  const prisma: any = {
    $transaction: vi.fn(async (fn: any) =>
      typeof fn === 'function' ? fn(tx) : Promise.all(fn),
    ),
    masjid: {
      findUnique: vi.fn().mockResolvedValue(masjid),
      findMany: vi.fn().mockResolvedValue([masjid]),
      update: vi.fn().mockResolvedValue(masjid),
    },
    adminAccount: {
      findUnique: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([admin]),
      create: vi.fn().mockResolvedValue(admin),
      findFirst: vi.fn().mockResolvedValue(admin),
      update: vi.fn().mockResolvedValue(admin),
    },
    adminSession: { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) },
    apiCredential: {
      create: vi.fn().mockResolvedValue(credential),
      findMany: vi.fn().mockResolvedValue([credential]),
      findFirst: vi.fn().mockResolvedValue(credential),
      update: vi
        .fn()
        .mockResolvedValue({ ...credential, revokedAt: new Date() }),
    },
    auditLog: { create: vi.fn().mockResolvedValue({ id: 1 }) },
  };
  return {
    service: new PlatformService(prisma),
    prisma,
    tx,
    masjid,
    admin,
    credential,
  };
}
describe('PlatformService', () => {
  it('provisions a tenant, its first admin, defaults, API key and audit record atomically', async () => {
    const { service, tx } = setup();
    const result = await service.provision(
      {
        name: 'East Masjid',
        slug: 'east-masjid',
        latitude: 49,
        longitude: -123,
        timezone: 'America/Vancouver',
        adminEmail: 'EAST-ADMIN@EXAMPLE.COM',
        adminPassword: 'long-partner-password',
        apiKeyName: 'display',
      },
      1,
    );
    expect(result.masjid.id).toBe(4);
    expect(tx.masjid.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'PENDING_APPROVAL' }),
      }),
    );
    expect(result.admin?.email).toBe('east-admin@example.com');
    expect(result.apiCredential.key).toMatch(/^iqm_/);
    expect(tx.iqamaRuleVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ masjidId: 4 }),
      }),
    );
    expect(tx.auditLog.create).toHaveBeenCalled();
  });
  it('validates timezone and password length before provisioning', async () => {
    const { service, prisma } = setup();
    await expect(
      service.provision(
        {
          name: 'x',
          slug: 'x',
          latitude: 0,
          longitude: 0,
          timezone: 'Not/AZone',
          adminEmail: 'admin@example.com',
          adminPassword: 'long-password',
        },
        1,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.provision(
        {
          name: 'x',
          slug: 'x',
          latitude: 0,
          longitude: 0,
          timezone: 'UTC',
          adminEmail: 'admin@example.com',
          adminPassword: 'short',
        },
        1,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
  it('converts unique conflicts into a safe conflict response', async () => {
    const { service, prisma } = setup();
    prisma.$transaction.mockRejectedValue(
      new Error('Unique constraint failed'),
    );
    await expect(
      service.provision(
        {
          name: 'x',
          slug: 'x',
          latitude: 0,
          longitude: 0,
          timezone: 'UTC',
          adminEmail: 'admin@example.com',
          adminPassword: 'long-password',
        },
        1,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });
  it('lists tenants without exposing sensitive account data', async () => {
    const { service, prisma } = setup();
    await expect(service.list()).resolves.toEqual([
      expect.objectContaining({ slug: 'east-masjid' }),
    ]);
    expect(prisma.masjid.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { name: 'asc' } }),
    );
  });
  it('updates tenant metadata and records before/after audit data', async () => {
    const { service, prisma } = setup();
    await service.update(
      4,
      { name: 'East Masjid Updated', timezone: 'UTC', isActive: false },
      1,
    );
    expect(prisma.masjid.update).toHaveBeenCalledWith({
      where: { id: 4 },
      data: { name: 'East Masjid Updated', timezone: 'UTC', isActive: false },
    });
    expect(prisma.auditLog.create).toHaveBeenCalled();
    prisma.masjid.findUnique.mockResolvedValue(null);
    await expect(
      service.update(99, { name: 'missing' }, 1),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
  it('maps lifecycle status to the legacy active flag', async () => {
    const { service, prisma } = setup();
    await service.update(4, { status: 'ACTIVE' }, 1);
    expect(prisma.masjid.update).toHaveBeenCalledWith({
      where: { id: 4 },
      data: { status: 'ACTIVE', isActive: true },
    });
    await service.update(4, { status: 'SUSPENDED' }, 1);
    expect(prisma.masjid.update).toHaveBeenLastCalledWith({
      where: { id: 4 },
      data: { status: 'SUSPENDED', isActive: false },
    });
  });
  it('creates and lists masjid administrators, enforcing password policy', async () => {
    const { service, prisma } = setup();
    await expect(
      service.createAdmin(4, 'NEW-ADMIN', 'short', 1),
    ).rejects.toBeInstanceOf(BadRequestException);
    await service.createAdmin(4, 'NEW-ADMIN', 'a-long-password', 1);
    expect(prisma.adminAccount.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ masjidId: 4, role: 'MASJID_ADMIN' }),
      }),
    );
    await service.listAdmins(4);
    expect(prisma.adminAccount.findMany).toHaveBeenCalled();
    prisma.adminAccount.create.mockRejectedValue({ code: 'P2002' });
    await expect(
      service.createAdmin(4, 'dup-admin', 'a-long-password', 1),
    ).rejects.toBeInstanceOf(ConflictException);
  });
  it('resets or disables only a masjid admin and revokes sessions on deactivation', async () => {
    const { service, prisma } = setup();
    await service.updateAdmin(4, 8, 1, {
      password: 'a-new-long-password',
      isActive: false,
    });
    expect(prisma.adminSession.deleteMany).toHaveBeenCalledWith({
      where: { adminId: 8 },
    });
    prisma.adminAccount.findFirst.mockResolvedValue(null);
    await expect(
      service.updateAdmin(4, 99, 1, { isActive: false }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
  it('issues only supported read-only API scopes and lists credentials without keys', async () => {
    const { service, prisma } = setup();
    await expect(
      service.createCredential(4, 'display', ['admin:write'], 1),
    ).rejects.toBeInstanceOf(BadRequestException);
    const key = await service.createCredential(
      4,
      'display',
      ['schedule:read', 'hijri:read'],
      1,
    );
    expect(key.key).toMatch(/^iqm_/);
    await service.listCredentials(4);
    expect(prisma.apiCredential.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.not.objectContaining({ keyHash: true }),
      }),
    );
  });
  it('revokes a credential only within its tenant', async () => {
    const { service, prisma } = setup();
    await service.revokeCredential(9, 1, 4);
    expect(prisma.apiCredential.findFirst).toHaveBeenCalledWith({
      where: { id: 9, masjidId: 4 },
    });
    prisma.apiCredential.findFirst.mockResolvedValue(null);
    await expect(service.revokeCredential(9, 1, 99)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('PlatformService delete operations', () => {
  function makeDeletePrisma() {
    const tx = {
      override: {
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      specialPrayer: {
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      qiyamConfig: {
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      iqamaRuleVersion: {
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      apiCredential: {
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      accessRequest: {
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      adminSession: {
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      auditLog: {
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        create: vi.fn().mockResolvedValue({ id: 1 }),
      },
      masjid: {
        delete: vi.fn().mockResolvedValue({ id: 2 }),
      },
      masjidInvite: {
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      adminAccount: {
        delete: vi.fn().mockResolvedValue({ id: 2 }),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
    };

    const prisma = {
      masjid: {
        findUnique: vi.fn(),
        count: vi.fn(),
      },
      adminAccount: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        count: vi.fn(),
      },
      $transaction: vi.fn(async (cb: (client: typeof tx) => unknown) => cb(tx)),
      _tx: tx,
    };

    return prisma;
  }

  it('deletes a masjid with logo and cleans up logo', async () => {
    const prisma = makeDeletePrisma();
    prisma.masjid.findUnique.mockResolvedValue({
      id: 2,
      slug: 'test-masjid',
      name: 'Test Masjid',
      status: 'ACTIVE',
      logoUrl: 'logos/2.png',
    });
    prisma.masjid.count.mockResolvedValue(2);

    const logos = { delete: vi.fn().mockResolvedValue(undefined) };
    const service = new PlatformService(
      prisma as never,
      undefined,
      undefined,
      logos as never,
    );

    const result = await service.deleteMasjid(2, 1);

    expect(result).toEqual({
      deleted: true,
      id: 2,
      slug: 'test-masjid',
      name: 'Test Masjid',
    });
    expect(prisma._tx.override.deleteMany).toHaveBeenCalledWith({
      where: { masjidId: 2 },
    });
    expect(prisma._tx.specialPrayer.deleteMany).toHaveBeenCalledWith({
      where: { masjidId: 2 },
    });
    expect(prisma._tx.qiyamConfig.deleteMany).toHaveBeenCalledWith({
      where: { masjidId: 2 },
    });
    expect(prisma._tx.iqamaRuleVersion.deleteMany).toHaveBeenCalledWith({
      where: { masjidId: 2 },
    });
    expect(prisma._tx.apiCredential.deleteMany).toHaveBeenCalledWith({
      where: { masjidId: 2 },
    });
    expect(prisma._tx.masjidInvite.deleteMany).toHaveBeenCalledWith({
      where: { masjidId: 2 },
    });
    expect(prisma._tx.accessRequest.updateMany).toHaveBeenCalledWith({
      where: { requestedMasjidId: 2 },
      data: { requestedMasjidId: null },
    });
    expect(prisma._tx.adminSession.deleteMany).toHaveBeenCalledWith({
      where: { admin: { masjidId: 2 } },
    });
    expect(prisma._tx.adminAccount.updateMany).toHaveBeenCalledWith({
      where: { masjidId: 2 },
      data: { masjidId: null, isActive: false },
    });
    expect(prisma._tx.auditLog.deleteMany).toHaveBeenCalledWith({
      where: { masjidId: 2 },
    });
    expect(logos.delete).toHaveBeenCalledWith('logos/2.png');
  });

  it('prefers logoKey over logoUrl when cleaning up masjid logo', async () => {
    const prisma = makeDeletePrisma();
    prisma.masjid.findUnique.mockResolvedValue({
      id: 2,
      slug: 'test-masjid',
      name: 'Test Masjid',
      status: 'ACTIVE',
      logoKey: 'masjid-2.png',
      logoUrl: '/uploads/masjid-2.png',
    });
    prisma.masjid.count.mockResolvedValue(2);

    const logos = { delete: vi.fn().mockResolvedValue(undefined) };
    const service = new PlatformService(
      prisma as never,
      undefined,
      undefined,
      logos as never,
    );

    await service.deleteMasjid(2, 1);
    expect(logos.delete).toHaveBeenCalledWith('masjid-2.png');
  });

  it('deletes a masjid without logo', async () => {
    const prisma = makeDeletePrisma();
    prisma.masjid.findUnique.mockResolvedValue({
      id: 2,
      slug: 'no-logo',
      name: 'No Logo',
      status: 'ACTIVE',
      logoUrl: null,
    });
    prisma.masjid.count.mockResolvedValue(2);

    const logos = { delete: vi.fn() };
    const service = new PlatformService(
      prisma as never,
      undefined,
      undefined,
      logos as never,
    );

    const result = await service.deleteMasjid(2, 1);
    expect(result.deleted).toBe(true);
    expect(logos.delete).not.toHaveBeenCalled();
  });

  it('refuses to delete the last remaining masjid', async () => {
    const prisma = makeDeletePrisma();
    prisma.masjid.findUnique.mockResolvedValue({
      id: 1,
      slug: 'only-masjid',
      name: 'Only Masjid',
      status: 'ACTIVE',
      logoUrl: null,
    });
    prisma.masjid.count.mockResolvedValue(1);

    const service = new PlatformService(prisma as never);
    await expect(service.deleteMasjid(1, 1)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('throws NotFoundException when deleting a missing masjid', async () => {
    const prisma = makeDeletePrisma();
    prisma.masjid.findUnique.mockResolvedValue(null);

    const service = new PlatformService(prisma as never);
    await expect(service.deleteMasjid(999, 1)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('lists all users', async () => {
    const prisma = makeDeletePrisma();
    prisma.adminAccount.findMany.mockResolvedValue([
      { id: 1, email: 'admin@example.com', role: 'PLATFORM_ADMIN' },
    ]);

    const service = new PlatformService(prisma as never);
    const users = await service.listAllUsers();
    expect(users).toHaveLength(1);
    expect(prisma.adminAccount.findMany).toHaveBeenCalled();
  });

  it('refuses self-deletion', async () => {
    const prisma = makeDeletePrisma();
    const service = new PlatformService(prisma as never);

    await expect(service.deleteUser(1, 1)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('throws NotFoundException when user does not exist', async () => {
    const prisma = makeDeletePrisma();
    prisma.adminAccount.findUnique.mockResolvedValue(null);

    const service = new PlatformService(prisma as never);
    await expect(service.deleteUser(99, 1)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('throws NotFoundException when expectedMasjidId mismatches', async () => {
    const prisma = makeDeletePrisma();
    prisma.adminAccount.findUnique.mockResolvedValue({
      id: 2,
      email: 'imam@example.com',
      displayName: 'Imam',
      role: 'MASJID_ADMIN',
      isActive: true,
      masjidId: 3,
    });

    const service = new PlatformService(prisma as never);
    await expect(service.deleteUser(2, 1, 2)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('refuses to delete the last active platform administrator', async () => {
    const prisma = makeDeletePrisma();
    prisma.adminAccount.findUnique.mockResolvedValue({
      id: 2,
      email: 'admin@example.com',
      displayName: 'Admin',
      role: 'PLATFORM_ADMIN',
      isActive: true,
      masjidId: null,
    });
    prisma.adminAccount.count.mockResolvedValue(1);

    const service = new PlatformService(prisma as never);
    await expect(service.deleteUser(2, 1)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('deletes a non-last active platform administrator', async () => {
    const prisma = makeDeletePrisma();
    prisma.adminAccount.findUnique.mockResolvedValue({
      id: 2,
      email: 'admin2@example.com',
      displayName: 'Admin 2',
      role: 'PLATFORM_ADMIN',
      isActive: true,
      masjidId: null,
    });
    prisma.adminAccount.count.mockResolvedValue(2);

    const service = new PlatformService(prisma as never);
    const result = await service.deleteUser(2, 1);
    expect(result).toEqual({
      deleted: true,
      id: 2,
      email: 'admin2@example.com',
    });
  });

  it('deletes a masjid user with expectedMasjidId and cleans up invites and audit logs', async () => {
    const prisma = makeDeletePrisma();
    prisma.adminAccount.findUnique.mockResolvedValue({
      id: 2,
      email: 'imam@example.com',
      displayName: 'Imam',
      role: 'MASJID_ADMIN',
      isActive: true,
      masjidId: 2,
    });

    const service = new PlatformService(prisma as never);
    const result = await service.deleteUser(2, 1, 2);

    expect(result).toEqual({
      deleted: true,
      id: 2,
      email: 'imam@example.com',
    });
    expect(prisma._tx.masjidInvite.deleteMany).toHaveBeenCalledWith({
      where: { invitedBy: 2 },
    });
    expect(prisma._tx.auditLog.updateMany).toHaveBeenCalledWith({
      where: { actorId: 2 },
      data: { actorId: null },
    });
    expect(prisma._tx.adminAccount.delete).toHaveBeenCalledWith({
      where: { id: 2 },
    });
  });
});
