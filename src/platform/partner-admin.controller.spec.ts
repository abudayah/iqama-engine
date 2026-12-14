import { describe, expect, it, vi } from 'vitest';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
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
    getMonth: vi.fn().mockResolvedValue([{ date: '2027-03-10' }]),
  };
  const overrides: any = {
    assertNoOverlap: vi.fn().mockResolvedValue(undefined),
    listOverrides: vi.fn().mockResolvedValue([override]),
    getOverride: vi.fn().mockResolvedValue(override),
    createOverride: vi.fn().mockResolvedValue(override),
    updateOverride: vi.fn().mockResolvedValue(override),
    softDeleteOverride: vi.fn().mockResolvedValue(override),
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
    submitOverride: vi.fn().mockResolvedValue(undefined),
    deleteCalendarOverride: vi.fn().mockResolvedValue(undefined),
  };
  const qiyam: any = {
    getForYear: vi
      .fn()
      .mockResolvedValue({ hijri_year: 1448, start_time: '02:30' }),
    upsert: vi.fn().mockResolvedValue(undefined),
  };
  const adhan: any = {
    getConfig: vi.fn().mockResolvedValue({ method: 'NorthAmerica' }),
    getCatalog: vi.fn().mockReturnValue({ methods: ['NorthAmerica'] }),
    preview: vi.fn().mockResolvedValue({ previewId: 'p1' }),
    createVersion: vi.fn().mockResolvedValue({ id: 3 }),
    createPeriod: vi.fn().mockResolvedValue({ id: 4 }),
    updatePeriod: vi.fn().mockResolvedValue({ id: 4 }),
    deletePeriod: vi.fn().mockResolvedValue(undefined),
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
    const { controller, overrides, prisma } = setup();
    await controller.listOverrides(req);
    expect(overrides.listOverrides).toHaveBeenCalledWith(4);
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
    expect(overrides.createOverride).toHaveBeenCalledWith(
      {
        prayer: 'fajr',
        overrideType: 'FIXED',
        value: '04:25',
        startDate: '2027-01-01',
        endDate: '2027-01-31',
      },
      4,
    );
    await controller.updateOverride(5, { value: '04:30' } as any, req);
    expect(overrides.getOverride).toHaveBeenCalledWith(5, 4);
    expect(overrides.updateOverride).toHaveBeenCalledWith(
      5,
      { value: '04:30' },
      4,
    );
    await controller.deleteOverride(5, req);
    expect(overrides.softDeleteOverride).toHaveBeenCalledWith(5, 4);
    expect(prisma.auditLog.create).toHaveBeenCalled();
  });
  it('does not expose another tenant override by ID', async () => {
    const { controller, overrides } = setup();
    overrides.getOverride.mockRejectedValue(
      new NotFoundException('Override with ID 77 not found'),
    );
    overrides.softDeleteOverride.mockRejectedValue(
      new NotFoundException('Override with ID 77 not found'),
    );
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

  it('serves admin schedule and unified Hijri governance routes', async () => {
    const { controller, schedule, calendar, prisma } = setup();
    const platformReq: any = {
      principal: {
        actorId: 1,
        email: 'super@example.com',
        role: 'PLATFORM_ADMIN',
        masjidId: null,
      },
    };
    await expect(
      controller.getAdminSchedule('2027-03-10', req),
    ).resolves.toEqual({ date: '2027-03-10' });
    await expect(
      controller.getAdminSchedule('2027-03-11', req),
    ).rejects.toBeInstanceOf(NotFoundException);

    await controller.getHijriStatus(req);
    expect(calendar.getStatus).toHaveBeenCalledWith('America/Vancouver');

    await controller.submitHijriOverride(
      { hijriYear: 1448, hijriMonth: 9, length: 29 } as any,
      platformReq,
      '4',
    );
    expect(calendar.submitOverride).toHaveBeenCalledWith(
      { hijriYear: 1448, hijriMonth: 9, length: 29 },
      4,
    );
    expect(schedule.invalidateCache).toHaveBeenCalledWith(
      undefined,
      undefined,
      0,
    );

    await controller.deleteHijriOverride(platformReq, '4');
    expect(calendar.deleteCalendarOverride).toHaveBeenCalled();
    expect(prisma.auditLog.create).toHaveBeenCalled();
  });

  it('routes session-authenticated Adhan governance endpoints to AdhanConfigService', async () => {
    const { controller, adhan } = setup();
    const platformReq: any = {
      principal: {
        actorId: 1,
        email: 'super@example.com',
        role: 'PLATFORM_ADMIN',
        masjidId: null,
      },
    };
    expect(controller.getAdhanCatalog()).toEqual({ methods: ['NorthAmerica'] });
    await controller.previewAdhan({ type: 'version' } as any);
    await controller.createAdhanVersion({} as any, platformReq);
    await controller.createAdhanPeriod({} as any, platformReq);
    await controller.updateAdhanPeriod(4, {} as any);
    await controller.deleteAdhanPeriod(4, 'p1');
    expect(adhan.preview).toHaveBeenCalled();
    expect(adhan.createVersion).toHaveBeenCalledWith({}, 'super@example.com');
    expect(adhan.createPeriod).toHaveBeenCalledWith({}, 'super@example.com');
    expect(adhan.updatePeriod).toHaveBeenCalledWith(4, {});
    expect(adhan.deletePeriod).toHaveBeenCalledWith(4, 'p1');
  });

  it('publishes a pending masjid once at least one iqama rule version exists', async () => {
    const { controller, prisma, schedule } = setup();
    prisma.masjid.findUnique.mockResolvedValue({
      id: 4,
      name: 'Masjid al-Sahaba',
      slug: 'masjid-al-sahaba',
      address: '2626 Kingsway Ave',
      latitude: 49.2652047,
      longitude: -122.7789,
      timezone: 'America/Vancouver',
      themeColor: '#059669',
      status: 'PENDING_APPROVAL',
      isActive: true,
      logoUrl: '/api/v1/masjids/masjid-al-sahaba/logo',
      logoUpdatedAt: new Date('2026-12-12T18:00:00.000Z'),
    });
    prisma.iqamaRuleVersion = { count: vi.fn().mockResolvedValue(1) };
    prisma.masjid.update.mockResolvedValue({
      id: 4,
      name: 'Masjid al-Sahaba',
      slug: 'masjid-al-sahaba',
      address: '2626 Kingsway Ave',
      latitude: 49.2652047,
      longitude: -122.7789,
      timezone: 'America/Vancouver',
      themeColor: '#059669',
      status: 'ACTIVE',
      isActive: true,
      logoUrl: '/api/v1/masjids/masjid-al-sahaba/logo',
      logoUpdatedAt: new Date('2026-12-12T18:00:00.000Z'),
    });

    const pendingOwnerReq: any = {
      principal: {
        actorId: 7,
        role: 'MASJID_OWNER',
        masjidId: 4,
        masjidStatus: 'PENDING_APPROVAL',
      },
    };
    await expect(controller.publishMasjid(pendingOwnerReq)).rejects.toThrow(
      ForbiddenException,
    );

    const ownerWithoutStatusReq: any = {
      principal: { actorId: 7, role: 'MASJID_OWNER', masjidId: 4 },
    };
    await expect(
      controller.publishMasjid(ownerWithoutStatusReq),
    ).rejects.toThrow(ForbiddenException);

    const platformReq: any = {
      principal: { actorId: 1, role: 'PLATFORM_ADMIN', masjidId: null },
    };
    const published = await controller.publishMasjid(platformReq, '4');
    expect(published.status).toBe('ACTIVE');
    expect(published.slug).toBe('masjid-al-sahaba');
    expect(schedule.invalidateCache).toHaveBeenCalledWith(
      undefined,
      undefined,
      4,
    );

    prisma.iqamaRuleVersion.count.mockResolvedValueOnce(0);
    await expect(controller.publishMasjid(platformReq, '4')).rejects.toThrow(
      BadRequestException,
    );
  });
});
