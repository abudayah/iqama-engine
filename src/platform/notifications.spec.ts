import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import {
  MasjidOnboardingRequestsController,
  NotificationsController,
  PlatformMasjidOnboardingRequestsController,
} from './notifications.controller';
import { NotificationsService } from './notifications.service';

describe('NotificationsService', () => {
  function makePrisma() {
    return {
      notification: {
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(3),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findFirst: vi
          .fn()
          .mockResolvedValue({ id: 10, adminId: 5, readAt: new Date() }),
        createMany: vi.fn().mockResolvedValue({ count: 2 }),
      },
      adminAccount: {
        findMany: vi.fn().mockResolvedValue([
          { id: 1, role: 'PLATFORM_ADMIN' },
          { id: 2, role: 'MASJID_OWNER' },
        ]),
      },
      masjid: {
        findUnique: vi.fn().mockResolvedValue({ name: 'Masjid Al-Sahaba' }),
      },
    } as any;
  }

  it('lists notifications and unread counts scoped to adminId', async () => {
    const prisma = makePrisma();
    const service = new NotificationsService(prisma);

    await service.list(5);
    expect(prisma.notification.findMany).toHaveBeenCalledWith({
      where: { adminId: 5 },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    const unread = await service.unreadCount(5);
    expect(unread).toEqual({ count: 3 });
    expect(prisma.notification.count).toHaveBeenCalledWith({
      where: { adminId: 5, readAt: null },
    });
  });

  it('marks single notification read and throws 404 if not owned', async () => {
    const prisma = makePrisma();
    const service = new NotificationsService(prisma);

    const updated = await service.markRead(5, 10);
    expect(updated?.id).toBe(10);

    prisma.notification.updateMany.mockResolvedValueOnce({ count: 0 });
    prisma.notification.findFirst.mockResolvedValueOnce(null);
    await expect(service.markRead(5, 999)).rejects.toThrow(NotFoundException);
  });

  it('marks all notifications read for an admin', async () => {
    const prisma = makePrisma();
    prisma.notification.updateMany.mockResolvedValueOnce({ count: 4 });
    const service = new NotificationsService(prisma);

    expect(await service.markAllRead(5)).toEqual({ updated: 4 });
  });

  it('notifies active platform admins and masjid team members', async () => {
    const prisma = makePrisma();
    const service = new NotificationsService(prisma);

    await service.notifyPlatformAdmins(
      'MASJID_ONBOARDING_REQUEST',
      'New request',
      'Test Masjid requested to join.',
      '/admin/platform?tab=onboarding',
    );
    expect(prisma.notification.createMany).toHaveBeenCalledTimes(1);

    await service.notifyMasjidTeam(4, 1, 'new@masjid.org');
    expect(prisma.adminAccount.findMany).toHaveBeenLastCalledWith({
      where: {
        isActive: true,
        id: { not: 1 },
        OR: [
          {
            masjidId: 4,
            role: { in: ['MASJID_OWNER', 'MASJID_ADMIN'] },
          },
          {
            role: 'PLATFORM_ADMIN',
          },
        ],
      },
      select: { id: true, role: true },
    });
    expect(prisma.notification.createMany).toHaveBeenCalledTimes(2);
    expect(prisma.notification.createMany).toHaveBeenLastCalledWith({
      data: [
        {
          adminId: 1,
          type: 'TEAM_MEMBER_ADDED',
          title: 'New team member',
          message: 'new@masjid.org was added to Masjid Al-Sahaba.',
          href: '/admin/platform',
        },
        {
          adminId: 2,
          type: 'TEAM_MEMBER_ADDED',
          title: 'New team member',
          message: 'new@masjid.org was added to your masjid team.',
          href: '/admin/staff',
        },
      ],
    });

    // No-op when no recipients exist
    prisma.adminAccount.findMany.mockResolvedValueOnce([]);
    await service.notifyPlatformAdmins('X', 'T', 'M', '/');
    prisma.adminAccount.findMany.mockResolvedValueOnce([]);
    await service.notifyMasjidTeam(4, 1, 'another@masjid.org');
    expect(prisma.notification.createMany).toHaveBeenCalledTimes(2);
  });
});

describe('MasjidOnboardingRequestsController & PlatformMasjidOnboardingRequestsController', () => {
  it('creates a pending onboarding request, notifies platform admins, and does not leak PII on duplicate email', async () => {
    const createdAt = new Date('2026-12-06T00:00:00Z');
    const prisma: any = {
      masjidOnboardingRequest: {
        findFirst: vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({
          id: 7,
          status: 'PENDING',
          createdAt,
        }),
        create: vi.fn().mockResolvedValue({
          id: 7,
          masjidName: 'Masjid Noor',
          status: 'PENDING',
          createdAt,
        }),
      },
    };
    const notifications: any = {
      notifyPlatformAdmins: vi.fn().mockResolvedValue(undefined),
    };
    const controller = new MasjidOnboardingRequestsController(
      prisma,
      notifications,
    );

    const first = await controller.create({
      masjidName: '  Masjid Noor ',
      address: ' 123 Oak St ',
      adminEmail: ' Admin@Noor.org ',
    });
    expect(first).toEqual({ id: 7, status: 'PENDING', createdAt });
    expect(notifications.notifyPlatformAdmins).toHaveBeenCalledTimes(1);

    const duplicate = await controller.create({
      masjidName: 'Other Name',
      address: 'Other Addr',
      adminEmail: 'admin@noor.org',
    });
    expect(duplicate).toEqual({ id: 7, status: 'PENDING', createdAt });
    expect(duplicate).not.toHaveProperty('masjidName');
    expect(duplicate).not.toHaveProperty('address');
    expect(notifications.notifyPlatformAdmins).toHaveBeenCalledTimes(1);
  });

  it('lists and reviews onboarding requests with AuditLog and 404 check', async () => {
    const prisma: any = {
      masjidOnboardingRequest: {
        findMany: vi.fn().mockResolvedValue([{ id: 7, status: 'PENDING' }]),
        findUnique: vi
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce({ id: 7, status: 'PENDING' }),
        update: vi
          .fn()
          .mockResolvedValue({ id: 7, status: 'REVIEWED', reviewNote: 'OK' }),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue(undefined),
      },
    };
    const controller = new PlatformMasjidOnboardingRequestsController(prisma);
    const req: any = {
      principal: { actorId: 1, role: 'PLATFORM_ADMIN' },
    };

    expect(await controller.list()).toHaveLength(1);
    await expect(
      controller.review(999, { reviewNote: 'Checked' }, req),
    ).rejects.toThrow(NotFoundException);

    const reviewed = await controller.review(
      7,
      { reviewNote: '  Checked  ' },
      req,
    );
    expect(reviewed.status).toBe('REVIEWED');
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorId: 1,
        action: 'MASJID_ONBOARDING_REQUEST_REVIEWED',
        resourceId: '7',
      }),
    });
  });

  it('delegates NotificationsController endpoints to NotificationsService', async () => {
    const service: any = {
      list: vi.fn().mockResolvedValue([]),
      unreadCount: vi.fn().mockResolvedValue({ count: 0 }),
      markRead: vi.fn().mockResolvedValue({ id: 1 }),
      markAllRead: vi.fn().mockResolvedValue({ updated: 2 }),
    };
    const controller = new NotificationsController(service);
    const req: any = { principal: { actorId: 5 } };

    await controller.list(req);
    await controller.unreadCount(req);
    await controller.markRead(req, 1);
    await controller.markAllRead(req);

    expect(service.list).toHaveBeenCalledWith(5);
    expect(service.unreadCount).toHaveBeenCalledWith(5);
    expect(service.markRead).toHaveBeenCalledWith(5, 1);
    expect(service.markAllRead).toHaveBeenCalledWith(5);
  });
});
