import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { PartnerStaffController } from './partner-staff.controller';

describe('PartnerStaffController', () => {
  it('lists, creates, and updates staff scoped to the partner masjid', async () => {
    const platform: any = {
      listAdmins: vi.fn().mockResolvedValue([]),
      createAdmin: vi.fn().mockResolvedValue({
        id: 9,
        email: 'editor@example.com',
        role: 'MASJID_EDITOR',
      }),
      updateAdmin: vi.fn().mockResolvedValue({
        id: 9,
        email: 'editor@example.com',
        role: 'MASJID_ADMIN',
        isActive: true,
      }),
    };
    const notifications: any = {
      notifyMasjidTeam: vi.fn().mockResolvedValue(undefined),
    };
    const controller = new PartnerStaffController(platform, notifications);
    const req: any = {
      principal: {
        actorId: 5,
        email: 'owner@example.com',
        role: 'MASJID_OWNER',
        masjidId: 4,
      },
    };

    await controller.list(req);
    await controller.create(
      {
        email: 'editor@example.com',
        password: 'long-password',
        role: 'MASJID_EDITOR',
      },
      req,
    );
    await controller.update(9, { role: 'MASJID_ADMIN' }, req);

    expect(platform.listAdmins).toHaveBeenCalledWith(4);
    expect(platform.createAdmin).toHaveBeenCalledWith(
      4,
      'editor@example.com',
      'long-password',
      5,
      'MASJID_EDITOR',
      'MASJID_OWNER',
    );
    expect(notifications.notifyMasjidTeam).toHaveBeenCalledWith(
      4,
      5,
      'editor@example.com',
    );
    expect(platform.updateAdmin).toHaveBeenCalledWith(
      4,
      9,
      5,
      { role: 'MASJID_ADMIN' },
      'MASJID_OWNER',
    );
  });

  it('requires x-masjid-id for platform admins', () => {
    const controller = new PartnerStaffController({} as any, {} as any);
    expect(() =>
      controller.list({
        principal: { actorId: 1, role: 'PLATFORM_ADMIN' },
      } as any),
    ).toThrow(BadRequestException);
  });
});
