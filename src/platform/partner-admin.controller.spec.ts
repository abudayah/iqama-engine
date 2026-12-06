import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  EidPrayerDto,
  PartnerAdminController,
} from './partner-admin.controller';

function setup() {
  const masjid = {
    id: 4,
    name: 'East Masjid',
    slug: 'east-masjid',
    latitude: 49,
    longitude: -123,
    timezone: 'America/Vancouver',
    isActive: true,
  };
  const override = {
    id: 5,
    masjidId: 4,
    prayer: 'fajr',
    overrideType: 'FIXED',
    value: '04:20',
    startDate: new Date('2027-01-01'),
    endDate: new Date('2027-01-31'),
    deletedAt: null,
  };
  const prisma: any = {
    masjid: {
      findUnique: vi.fn().mockResolvedValue(masjid),
      update: vi.fn().mockResolvedValue(masjid),
    },
    override: {
      findMany: vi.fn().mockResolvedValue([override]),
      create: vi.fn().mockResolvedValue(override),
      findFirst: vi.fn().mockResolvedValue(override),
      update: vi.fn().mockResolvedValue(override),
    },
    auditLog: { create: vi.fn().mockResolvedValue({ id: 1 }) },
  };
  const schedule: any = {
    invalidateCache: vi.fn().mockResolvedValue(undefined),
  };
  const overrides: any = {
    assertNoOverlap: vi.fn().mockResolvedValue(undefined),
  };
  const iqama: any = {
    getConfig: vi.fn().mockResolvedValue({}),
    getCatalog: vi.fn().mockResolvedValue({ modifiers: [] }),
    preview: vi.fn().mockResolvedValue({ previewId: 'p' }),
    createVersion: vi.fn().mockResolvedValue({ id: 2 }),
  };
  const calendar: any = {
    getEidPrayers: vi.fn().mockResolvedValue([]),
    upsertSpecialPrayer: vi.fn().mockResolvedValue(undefined),
    getStatus: vi.fn().mockResolvedValue({ hijriYear: 1448 }),
  };
  const qiyam: any = {
    getForYear: vi
      .fn()
      .mockResolvedValue({ hijri_year: 1448, start_time: '02:30' }),
    upsert: vi.fn().mockResolvedValue(undefined),
  };
  const adhan: any = {
    getConfig: vi.fn().mockResolvedValue({ method: 'NorthAmerica' }),
  };
  return {
    controller: new PartnerAdminController(
      prisma,
      schedule,
      overrides,
      iqama,
      calendar,
      qiyam,
      adhan,
    ),
    prisma,
    schedule,
    overrides,
    iqama,
    calendar,
    qiyam,
    adhan,
    masjid,
    override,
  };
}
const req: any = {
  principal: {
    actorId: 11,
    email: 'east-admin@example.com',
    role: 'MASJID_ADMIN',
    masjidId: 4,
  },
};
describe('PartnerAdminController tenant isolation', () => {
  it('binds partner admins to their authenticated tenant and requires an explicit tenant for platform admins', () => {
    const { controller } = setup();
    expect((controller as any).tenant(req)).toBe(4);
    expect(() =>
      (controller as any).tenant({ principal: { role: 'PLATFORM_ADMIN' } }),
    ).toThrow(BadRequestException);
    expect(
      (controller as any).tenant(
        { principal: { role: 'PLATFORM_ADMIN' } },
        '9',
      ),
    ).toBe(9);
  });
  it('reads and updates only the authenticated masjid profile', async () => {
    const { controller, prisma, schedule } = setup();
    await controller.getMasjid(req);
    await controller.updateMasjid({ timezone: 'UTC' }, req);
    expect(prisma.masjid.findUnique).toHaveBeenCalledWith({ where: { id: 4 } });
    expect(prisma.masjid.update).toHaveBeenCalledWith({
      where: { id: 4 },
      data: { timezone: 'UTC' },
    });
    expect(schedule.invalidateCache).toHaveBeenCalledWith(
      undefined,
      undefined,
      4,
    );
  });
  it('lists, creates, updates and deletes tenant overrides with scoped overlap checks', async () => {
    const { controller, prisma, overrides, schedule } = setup();
    await controller.listOverrides(req);
    await controller.createOverride(
      {
        prayer: 'fajr',
        overrideType: 'FIXED',
        value: '04:25',
        startDate: '2027-01-01',
        endDate: '2027-01-31',
      } as any,
      req,
    );
    expect(overrides.assertNoOverlap).toHaveBeenCalledWith(
      'fajr',
      '2027-01-01',
      '2027-01-31',
      undefined,
      4,
    );
    expect(prisma.override.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ masjidId: 4 }),
    });
    await controller.updateOverride(5, { value: '04:30' } as any, req);
    expect(prisma.override.findFirst).toHaveBeenCalledWith({
      where: { id: 5, masjidId: 4, deletedAt: null },
    });
    await controller.deleteOverride(5, req);
    expect(schedule.invalidateCache).toHaveBeenCalled();
  });
  it('does not expose another tenant override by ID', async () => {
    const { controller, prisma } = setup();
    prisma.override.findFirst.mockResolvedValue(null);
    await expect(controller.updateOverride(77, {}, req)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(controller.deleteOverride(77, req)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
  it('routes Iqama preview and save through tenant-specific rule versions', async () => {
    const { controller, iqama, prisma } = setup();
    await controller.getIqama(req);
    await controller.previewIqama({ settings: '{}' } as any, req);
    await controller.saveIqama({ settings: '{}' } as any, req);
    expect(iqama.getConfig).toHaveBeenCalledWith(4);
    expect(iqama.preview).toHaveBeenCalledWith({ settings: '{}' }, 4);
    expect(iqama.createVersion).toHaveBeenCalledWith(
      { settings: '{}' },
      'east-admin@example.com',
      4,
    );
    expect(prisma.auditLog.create).toHaveBeenCalled();
  });
  it('scopes Eid prayer and Qiyam settings to the tenant timezone and ID', async () => {
    const { controller, calendar, qiyam, prisma, schedule } = setup();
    await controller.getEid(req);
    await controller.saveEid(
      {
        type: 'EID_AL_FITR',
        hijriYear: 1448,
        date: '2027-03-10',
        prayers: [{ label: 'First', time: '07:00' }],
      },
      req,
    );
    expect(calendar.upsertSpecialPrayer).toHaveBeenCalledWith(
      'EID_AL_FITR',
      1448,
      '2027-03-10',
      [{ label: 'First', time: '07:00' }],
      4,
    );
    await controller.getQiyam(req);
    await controller.saveQiyam({ hijriYear: 1448, start_time: '02:45' }, req);
    expect(qiyam.getForYear).toHaveBeenCalledWith(1448, 4);
    expect(qiyam.upsert).toHaveBeenCalledWith(1448, '02:45', 4);
    expect(schedule.invalidateCache).toHaveBeenCalledWith(
      undefined,
      undefined,
      4,
    );
    expect(prisma.auditLog.create).toHaveBeenCalled();
  });
  it('exposes centrally governed Adhan settings read-only', async () => {
    const { controller, adhan } = setup();
    await expect(controller.getAdhanReadOnly()).resolves.toEqual({
      method: 'NorthAmerica',
    });
    expect(adhan.getConfig).toHaveBeenCalled();
  });
  it('validates EidPrayerDto HH:mm slots and YYYY-MM-DD date', async () => {
    const validDto = plainToInstance(EidPrayerDto, {
      type: 'EID_AL_FITR',
      hijriYear: 1448,
      date: '2027-03-10',
      prayers: [{ label: '1st Eid Prayer', time: '07:30' }],
    });
    expect(await validate(validDto)).toHaveLength(0);

    const badDto = plainToInstance(EidPrayerDto, {
      type: 'EID_AL_FITR',
      hijriYear: 1448,
      date: '2027-03-10T00:00:00Z',
      prayers: [{ label: '1st Eid Prayer', time: '25:00' }],
    });
    expect((await validate(badDto)).length).toBeGreaterThan(0);
  });
  it('rejects non-positive x-masjid-id and throws 404 when target masjid does not exist', async () => {
    const { controller, prisma } = setup();
    expect(() =>
      (controller as any).tenant(
        { principal: { role: 'PLATFORM_ADMIN' } },
        '0',
      ),
    ).toThrow(BadRequestException);
    prisma.masjid.findUnique.mockResolvedValue(null);
    await expect(
      controller.getEid(
        { principal: { actorId: 1, role: 'PLATFORM_ADMIN' } } as any,
        '999',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      controller.getQiyam(
        { principal: { actorId: 1, role: 'PLATFORM_ADMIN' } } as any,
        '999',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
