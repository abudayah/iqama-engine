import { describe, expect, it, vi } from 'vitest';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { OnboardingController } from './onboarding.controller';

function makePrisma() {
  const tx = {
    accessRequest: {
      findUnique: vi.fn().mockResolvedValue(null),
      upsert: vi.fn().mockResolvedValue({
        id: 10,
        adminAccountId: 7,
        requestedMasjidId: 1,
        requestedMasjidName: null,
        message: 'I manage prayer times for Masjid Al-Hidayah',
        status: 'PENDING',
        requestedMasjid: {
          id: 1,
          name: 'Masjid Al-Hidayah',
          slug: 'masjid-al-hidayah',
        },
      }),
    },
    auditLog: {
      create: vi.fn().mockResolvedValue({ id: 1 }),
    },
  };
  return {
    tx,
    prisma: {
      masjid: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 1,
            name: 'Masjid Al-Hidayah',
            slug: 'masjid-al-hidayah',
            address: 'Port Coquitlam, BC',
          },
        ]),
        findFirst: vi.fn().mockResolvedValue({ id: 1 }),
      },
      accessRequest: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
      $transaction: vi.fn((fn: (client: typeof tx) => unknown) => fn(tx)),
    },
  };
}

const pendingReq: any = {
  principal: {
    actorId: 7,
    email: 'volunteer@masjid.org',
    role: 'PENDING_USER',
    masjidId: null,
  },
};

function makeNotifications() {
  return {
    notifyPlatformAdmins: vi.fn().mockResolvedValue(undefined),
  };
}

describe('OnboardingController access requests', () => {
  it('lists active masjids for pending users', async () => {
    const { prisma } = makePrisma();
    const controller = new OnboardingController(
      prisma as any,
      makeNotifications() as any,
    );
    const list = await controller.listAvailableMasjids(pendingReq);
    expect(list).toHaveLength(1);
    expect(prisma.masjid.findMany).toHaveBeenCalledWith({
      where: { isActive: true, status: 'ACTIVE' },
      select: { id: true, name: true, slug: true, address: true },
      orderBy: { name: 'asc' },
    });
  });

  it('rejects non-pending users from onboarding endpoints', async () => {
    const { prisma } = makePrisma();
    const controller = new OnboardingController(
      prisma as any,
      makeNotifications() as any,
    );
    const adminReq: any = {
      principal: { actorId: 1, role: 'MASJID_ADMIN', masjidId: 1 },
    };
    await expect(controller.listAvailableMasjids(adminReq)).rejects.toThrow(
      BadRequestException,
    );
    await expect(controller.getMyAccessRequest(adminReq)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('submits an access request for an existing masjid, writes an audit log, and notifies platform admins', async () => {
    const { prisma, tx } = makePrisma();
    const notifications = makeNotifications();
    const controller = new OnboardingController(
      prisma as any,
      notifications as any,
    );
    const result = await controller.submitAccessRequest(
      {
        masjidId: 1,
        message: '  I manage prayer times for Masjid Al-Hidayah  ',
      },
      pendingReq,
    );
    expect(result.request.status).toBe('PENDING');
    expect(tx.accessRequest.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { adminAccountId: 7 },
        create: expect.objectContaining({
          adminAccountId: 7,
          requestedMasjidId: 1,
          requestedMasjidName: null,
          message: 'I manage prayer times for Masjid Al-Hidayah',
        }),
      }),
    );
    expect(tx.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'ACCESS_REQUEST_SUBMITTED',
          resourceType: 'AccessRequest',
        }),
      }),
    );
    expect(notifications.notifyPlatformAdmins).toHaveBeenCalledWith(
      'ACCESS_REQUEST_SUBMITTED',
      'New masjid access request',
      'volunteer@masjid.org requested access to Masjid Al-Hidayah.',
      '/admin/platform',
    );
  });

  it('rejects when message is too short after trimming or masjid is missing', async () => {
    const { prisma } = makePrisma();
    const controller = new OnboardingController(
      prisma as any,
      makeNotifications() as any,
    );
    await expect(
      controller.submitAccessRequest(
        { masjidId: 1, message: '   hi   ' },
        pendingReq,
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      controller.submitAccessRequest(
        { message: 'I am the imam at the local masjid' },
        pendingReq,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects unknown masjidId with 404 and already-approved request with 409', async () => {
    const { prisma, tx } = makePrisma();
    prisma.masjid.findFirst.mockResolvedValueOnce(null);
    const controller = new OnboardingController(
      prisma as any,
      makeNotifications() as any,
    );
    await expect(
      controller.submitAccessRequest(
        { masjidId: 999, message: 'I am the volunteer coordinator at masjid' },
        pendingReq,
      ),
    ).rejects.toThrow(NotFoundException);

    tx.accessRequest.findUnique.mockResolvedValueOnce({
      id: 10,
      status: 'APPROVED',
    });
    await expect(
      controller.submitAccessRequest(
        { masjidId: 1, message: 'I am the volunteer coordinator at masjid' },
        pendingReq,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('notifies platform admins when a self-registered masjid requires approval', async () => {
    const { prisma, tx } = makePrisma();
    (tx as any).masjid = {
      create: vi.fn().mockResolvedValue({
        id: 22,
        name: 'Masjid Al-Sahaba',
        slug: 'masjid-al-sahaba',
        status: 'PENDING_APPROVAL',
      }),
    };
    (tx as any).iqamaRuleVersion = {
      create: vi.fn().mockResolvedValue({ id: 1 }),
    };
    (tx as any).adminAccount = {
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    };
    const notifications = makeNotifications();
    const controller = new OnboardingController(
      prisma as any,
      notifications as any,
    );

    const res = await controller.createMasjid(
      {
        name: 'Masjid Al-Sahaba',
        slug: 'masjid-al-sahaba',
        latitude: 49.2,
        longitude: -122.9,
        timezone: 'America/Vancouver',
      },
      pendingReq,
    );

    expect(res.approvalRequired).toBe(true);
    expect(notifications.notifyPlatformAdmins).toHaveBeenCalledWith(
      'MASJID_PENDING_APPROVAL',
      'New masjid awaiting approval',
      'Masjid Al-Sahaba was registered by volunteer@masjid.org and is awaiting approval.',
      '/admin/platform',
    );
  });

  it('throws 409 Conflict when onboarding masjid slug is already taken', async () => {
    const { prisma, tx } = makePrisma();
    (tx as any).masjid = {
      create: vi.fn().mockRejectedValue({ code: 'P2002' }),
    };
    const controller = new OnboardingController(
      prisma as any,
      makeNotifications() as any,
    );

    await expect(
      controller.createMasjid(
        {
          name: 'Masjid Al-Sahaba',
          slug: 'masjid-al-sahaba',
          latitude: 49.2,
          longitude: -122.9,
          timezone: 'America/Vancouver',
          themeColor: '#059669',
        },
        pendingReq,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('uploads logo for a pending masjid and rejects invalid files or non-pending masjids', async () => {
    const { prisma, tx } = makePrisma();
    prisma.masjid.findUnique = vi.fn().mockResolvedValue({
      id: 22,
      slug: 'masjid-al-sahaba',
      status: 'PENDING_APPROVAL',
      isActive: true,
      logoKey: null,
    });
    prisma.masjid.update = vi.fn().mockResolvedValue({ id: 22 });
    prisma.auditLog = { create: vi.fn().mockResolvedValue({ id: 1 }) };
    prisma.$transaction = vi.fn((arg: any) =>
      Array.isArray(arg) ? Promise.all(arg) : arg(tx),
    );
    const logos: any = {
      save: vi.fn().mockResolvedValue({
        key: 'logos/22/test.webp',
        bytes: 1024,
        mimeType: 'image/webp',
      }),
      delete: vi.fn().mockResolvedValue(undefined),
    };
    const controller = new OnboardingController(
      prisma as any,
      makeNotifications() as any,
      logos,
    );
    const ownerReq: any = {
      principal: {
        actorId: 7,
        email: 'imam@masjid.ca',
        role: 'MASJID_OWNER',
        masjidId: 22,
      },
    };

    const res = await controller.uploadPendingMasjidLogo(
      { buffer: Buffer.from('fake-png') },
      ownerReq,
    );
    expect(res.logoUrl).toMatch(
      /^\/api\/v1\/masjids\/masjid-al-sahaba\/logo\?v=\d+$/,
    );
    expect(logos.save).toHaveBeenCalledWith(22, Buffer.from('fake-png'));

    logos.save.mockRejectedValueOnce(new Error('bad image'));
    await expect(
      controller.uploadPendingMasjidLogo(
        { buffer: Buffer.from('not-an-image') },
        ownerReq,
      ),
    ).rejects.toThrow(BadRequestException);

    prisma.masjid.findUnique.mockResolvedValueOnce({
      id: 22,
      slug: 'masjid-al-sahaba',
      status: 'ACTIVE',
      isActive: true,
    });
    await expect(
      controller.uploadPendingMasjidLogo(
        { buffer: Buffer.from('fake-png') },
        ownerReq,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects onboarding actions when emailVerified is false', async () => {
    const { prisma } = makePrisma();
    const controller = new OnboardingController(
      prisma as any,
      makeNotifications() as any,
    );
    const unverifiedReq: any = {
      principal: {
        actorId: 7,
        email: 'imam@masjid.ca',
        role: 'PENDING_USER',
        masjidId: null,
        emailVerified: false,
      },
    };
    await expect(
      controller.listAvailableMasjids(unverifiedReq),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      controller.createMasjid(
        {
          name: 'Masjid Al-Sahaba',
          slug: 'masjid-al-sahaba',
          latitude: 49.2,
          longitude: -122.9,
          timezone: 'America/Vancouver',
        },
        unverifiedReq,
      ),
    ).rejects.toThrow(ForbiddenException);
  });
});
