import { describe, expect, it, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import { PublicMasjidsController } from './public-masjids.controller';
import { ScheduleController } from './schedule.controller';

describe('PublicMasjidsController', () => {
  it('returns only active masjids with public fields and marks id=1 as isDefault', async () => {
    const prisma: any = {
      masjid: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 1,
            name: 'Masjid Al-Hidayah',
            slug: 'masjid-al-hidayah',
            address: 'Port Coquitlam, BC',
            latitude: 49.2628,
            longitude: -122.7811,
            timezone: 'America/Vancouver',
            logoUrl: null,
            themeColor: '#1e3a5f',
          },
          {
            id: 2,
            name: 'Masjid Al-Noor',
            slug: 'masjid-al-noor',
            address: 'Surrey, BC',
            latitude: 49.1913,
            longitude: -122.849,
            timezone: 'America/Vancouver',
            logoUrl: '/api/v1/masjids/masjid-al-noor/logo?v=1',
            themeColor: '#0f766e',
          },
        ]),
      },
    };
    const controller = new PublicMasjidsController(prisma);
    const result = await controller.listPublicMasjids();

    expect(prisma.masjid.findMany).toHaveBeenCalledWith({
      where: { isActive: true, status: 'ACTIVE' },
      select: {
        id: true,
        name: true,
        slug: true,
        address: true,
        websiteUrl: true,
        latitude: true,
        longitude: true,
        timezone: true,
        logoUrl: true,
        themeColor: true,
      },
      orderBy: [{ id: 'asc' }],
    });
    expect(result).toHaveLength(2);
    expect(result[0].isDefault).toBe(true);
    expect(result[1].isDefault).toBe(false);
    expect((result[0] as any).logoKey).toBeUndefined();
  });
});

describe('ScheduleController masjid slug query', () => {
  it('resolves an active masjid by slug and forwards its masjidId to ScheduleService', async () => {
    const scheduleService: any = {
      getScheduleForDate: vi.fn().mockResolvedValue({ date: '2026-12-06' }),
      getScheduleForRange: vi.fn().mockResolvedValue([{ date: '2026-12-06' }]),
    };
    const prisma: any = {
      masjid: {
        findUnique: vi.fn().mockResolvedValue({
          id: 2,
          slug: 'masjid-al-noor',
          isActive: true,
          status: 'ACTIVE',
        }),
      },
    };
    const controller = new ScheduleController(scheduleService, prisma);

    await controller.getSchedule({
      date: '2026-12-06',
      masjid: 'masjid-al-noor',
    });
    expect(prisma.masjid.findUnique).toHaveBeenCalledWith({
      where: { slug: 'masjid-al-noor' },
    });
    expect(scheduleService.getScheduleForDate).toHaveBeenCalledWith(
      '2026-12-06',
      2,
    );

    await controller.getSchedule({
      start_date: '2026-12-01',
      end_date: '2026-12-07',
      masjid: 'masjid-al-noor',
    });
    expect(scheduleService.getScheduleForRange).toHaveBeenCalledWith(
      '2026-12-01',
      '2026-12-07',
      2,
    );
  });

  it('returns 404 when requested masjid slug does not exist or is not ACTIVE', async () => {
    const scheduleService: any = {
      getScheduleForDate: vi.fn(),
      getScheduleForRange: vi.fn(),
    };
    const prisma: any = {
      masjid: {
        findUnique: vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({
          id: 3,
          slug: 'pending-masjid',
          isActive: true,
          status: 'PENDING_APPROVAL',
        }),
      },
    };
    const controller = new ScheduleController(scheduleService, prisma);

    await expect(
      controller.getSchedule({ date: '2026-12-06', masjid: 'missing' }),
    ).rejects.toThrow(NotFoundException);
    await expect(
      controller.getSchedule({ date: '2026-12-06', masjid: 'pending-masjid' }),
    ).rejects.toThrow(NotFoundException);
  });
});
