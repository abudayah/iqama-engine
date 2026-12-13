import { describe, expect, it, vi } from 'vitest';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PlatformService } from './platform.service';
import { PlatformAccessRequestsController } from './platform-access-requests.controller';

describe('PlatformAccessRequestsController', () => {
  it('delegates list, approve, and reject and validates status query', async () => {
    const service: any = {
      listAccessRequests: vi.fn().mockResolvedValue([]),
      approveAccessRequest: vi
        .fn()
        .mockResolvedValue({ id: 5, status: 'APPROVED' }),
      rejectAccessRequest: vi
        .fn()
        .mockResolvedValue({ id: 5, status: 'REJECTED' }),
    };
    const controller = new PlatformAccessRequestsController(service);
    const req: any = { principal: { actorId: 1 } };

    await controller.list('PENDING');
    expect(service.listAccessRequests).toHaveBeenCalledWith('PENDING');

    expect(() => controller.list('INVALID')).toThrow(BadRequestException);

    await controller.approve(
      5,
      { masjidId: 2, role: 'MASJID_ADMIN', reviewNote: 'Verified' },
      req,
    );
    expect(service.approveAccessRequest).toHaveBeenCalledWith(
      5,
      { masjidId: 2, role: 'MASJID_ADMIN', reviewNote: 'Verified' },
      1,
    );

    await controller.reject(5, { reviewNote: 'Unknown user' }, req);
    expect(service.rejectAccessRequest).toHaveBeenCalledWith(
      5,
      { reviewNote: 'Unknown user' },
      1,
    );
  });
});

describe('PlatformService access requests', () => {
  function makeTx() {
    return {
      accessRequest: {
        findUnique: vi.fn().mockResolvedValue({
          id: 5,
          adminAccountId: 11,
          requestedMasjidId: 1,
          requestedMasjidName: null,
          message: 'Volunteer handling prayer schedule',
          status: 'PENDING',
          adminAccount: {
            id: 11,
            email: 'volunteer@example.com',
            role: 'PENDING_USER',
            masjidId: null,
          },
        }),
        update: vi.fn().mockResolvedValue({
          id: 5,
          status: 'APPROVED',
          message: 'Volunteer handling prayer schedule',
          requestedMasjidId: 2,
          requestedMasjidName: null,
          requestedMasjid: { id: 2, name: 'Masjid B', slug: 'masjid-b' },
          reviewNote: 'Assigned',
          reviewedAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
          adminAccount: {
            id: 11,
            email: 'volunteer@example.com',
            displayName: 'Bilal',
            avatarUrl: null,
            role: 'MASJID_ADMIN',
            masjidId: 2,
            isActive: true,
          },
        }),
      },
      masjid: {
        findUnique: vi.fn().mockResolvedValue({
          id: 2,
          name: 'Masjid B',
          slug: 'masjid-b',
          isActive: true,
          status: 'ACTIVE',
        }),
      },
      adminAccount: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: 1 }),
      },
    };
  }

  it('approves a pending request and assigns masjidId + role atomically', async () => {
    const tx = makeTx();
    const prisma: any = {
      $transaction: vi.fn((fn: (c: typeof tx) => unknown) => fn(tx)),
    };
    const service = new PlatformService(prisma);
    const result = await service.approveAccessRequest(
      5,
      { masjidId: 2, role: 'MASJID_ADMIN', reviewNote: 'Assigned' },
      1,
    );
    expect(result.status).toBe('APPROVED');
    expect(result.applicant.role).toBe('MASJID_ADMIN');
    expect(result.applicant.masjidId).toBe(2);
    expect(tx.adminAccount.updateMany).toHaveBeenCalledWith({
      where: { id: 11, role: 'PENDING_USER', masjidId: null },
      data: { role: 'MASJID_ADMIN', masjidId: 2, isActive: true },
    });
    expect(tx.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'ACCESS_REQUEST_APPROVED' }),
      }),
    );
  });

  it('approves a pending request as PLATFORM_ADMIN with masjidId=null', async () => {
    const tx = makeTx();
    tx.accessRequest.update.mockResolvedValueOnce({
      id: 5,
      status: 'APPROVED',
      message: 'Imam requesting super admin access',
      requestedMasjidId: 1,
      requestedMasjidName: null,
      requestedMasjid: {
        id: 1,
        name: 'Masjid Al-Hidayah',
        slug: 'masjid-al-hidayah',
      },
      reviewNote: null,
      reviewedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
      adminAccount: {
        id: 11,
        email: 'imam@example.com',
        displayName: 'Imam',
        avatarUrl: null,
        role: 'PLATFORM_ADMIN',
        masjidId: null,
        isActive: true,
      },
    });
    const prisma: any = {
      $transaction: vi.fn((fn: (c: typeof tx) => unknown) => fn(tx)),
    };
    const service = new PlatformService(prisma);
    const result = await service.approveAccessRequest(
      5,
      { role: 'PLATFORM_ADMIN' },
      1,
    );
    expect(result.applicant.role).toBe('PLATFORM_ADMIN');
    expect(result.applicant.masjidId).toBeNull();
    expect(tx.adminAccount.updateMany).toHaveBeenCalledWith({
      where: { id: 11, role: 'PENDING_USER', masjidId: null },
      data: { role: 'PLATFORM_ADMIN', masjidId: null, isActive: true },
    });
  });

  it('requires masjidId when approving a non-platform masjid role', async () => {
    const tx = makeTx();
    const prisma: any = {
      $transaction: vi.fn((fn: (c: typeof tx) => unknown) => fn(tx)),
    };
    const service = new PlatformService(prisma);
    await expect(
      service.approveAccessRequest(5, { role: 'MASJID_ADMIN' }, 1),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects approving suspended masjid, missing request, or already-reviewed request', async () => {
    const tx = makeTx();
    const prisma: any = {
      $transaction: vi.fn((fn: (c: typeof tx) => unknown) => fn(tx)),
    };
    const service = new PlatformService(prisma);

    tx.masjid.findUnique.mockResolvedValueOnce({
      id: 2,
      isActive: true,
      status: 'SUSPENDED',
    });
    await expect(
      service.approveAccessRequest(
        5,
        { masjidId: 2, role: 'MASJID_EDITOR' },
        1,
      ),
    ).rejects.toThrow(BadRequestException);

    tx.accessRequest.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.approveAccessRequest(
        99,
        { masjidId: 2, role: 'MASJID_EDITOR' },
        1,
      ),
    ).rejects.toThrow(NotFoundException);

    tx.accessRequest.findUnique.mockResolvedValueOnce({
      id: 5,
      status: 'REJECTED',
    });
    await expect(
      service.approveAccessRequest(
        5,
        { masjidId: 2, role: 'MASJID_EDITOR' },
        1,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects a pending access request with optional note and audit log', async () => {
    const tx = makeTx();
    tx.accessRequest.update.mockResolvedValueOnce({
      id: 5,
      status: 'REJECTED',
      message: 'Volunteer handling prayer schedule',
      requestedMasjidId: 1,
      requestedMasjidName: null,
      requestedMasjid: { id: 1, name: 'Masjid A', slug: 'masjid-a' },
      reviewNote: 'Please contact masjid office first',
      reviewedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
      adminAccount: {
        id: 11,
        email: 'volunteer@example.com',
        displayName: 'Bilal',
        avatarUrl: null,
        role: 'PENDING_USER',
        masjidId: null,
        isActive: true,
      },
    });
    const prisma: any = {
      $transaction: vi.fn((fn: (c: typeof tx) => unknown) => fn(tx)),
    };
    const service = new PlatformService(prisma);
    const result = await service.rejectAccessRequest(
      5,
      { reviewNote: 'Please contact masjid office first' },
      1,
    );
    expect(result.status).toBe('REJECTED');
    expect(result.reviewNote).toBe('Please contact masjid office first');
    expect(tx.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'ACCESS_REQUEST_REJECTED' }),
      }),
    );
  });

  it('sends an approval email when an access request is approved', async () => {
    const tx = makeTx();
    const prisma: any = {
      $transaction: vi.fn((fn: (client: typeof tx) => unknown) => fn(tx)),
    };
    const mail: any = {
      sendApprovalEmail: vi.fn().mockResolvedValue({ sent: true }),
    };
    const service = new PlatformService(prisma, undefined, mail);
    const result = await service.approveAccessRequest(
      5,
      { masjidId: 2, role: 'MASJID_OWNER', reviewNote: 'Verified' },
      1,
    );
    expect(result.status).toBe('APPROVED');
    expect(mail.sendApprovalEmail).toHaveBeenCalledWith({
      to: 'volunteer@example.com',
      displayName: 'Bilal',
      masjidName: 'Masjid B',
    });
  });
});
