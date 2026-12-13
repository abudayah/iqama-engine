import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PlatformService } from './platform.service';

function makeMockPrisma() {
  const tx = {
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

describe('PlatformService delete operations', () => {
  it('deletes a masjid and cleans up its logo', async () => {
    const prisma = makeMockPrisma();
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
    expect(prisma._tx.auditLog.deleteMany).toHaveBeenCalledWith({
      where: { masjidId: 2 },
    });
    expect(prisma._tx.masjid.delete).toHaveBeenCalledWith({ where: { id: 2 } });
    expect(prisma._tx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorId: 1,
        action: 'MASJID_DELETED',
        resourceId: '2',
      }),
    });
    expect(logos.delete).toHaveBeenCalledWith('logos/2.png');
  });

  it('refuses to delete the last remaining masjid', async () => {
    const prisma = makeMockPrisma();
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
    const prisma = makeMockPrisma();
    prisma.masjid.findUnique.mockResolvedValue(null);

    const service = new PlatformService(prisma as never);
    await expect(service.deleteMasjid(999, 1)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('refuses self-deletion', async () => {
    const prisma = makeMockPrisma();
    const service = new PlatformService(prisma as never);

    await expect(service.deleteUser(1, 1)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('refuses to delete the last active platform administrator', async () => {
    const prisma = makeMockPrisma();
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

  it('deletes a user and cleans up invites and audit logs', async () => {
    const prisma = makeMockPrisma();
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
