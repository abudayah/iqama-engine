import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AdhanAdapter } from '../adhan/adhan.adapter';
import { PrismaService } from '../prisma/prisma.service';
import { ScheduleBuilderService } from '../schedule-builder/schedule-builder.service';
import { AdhanConfigService } from './adhan-config.service';
import type {
  AdhanConfigPeriodRecord,
  AdhanConfigVersionRecord,
  AdhanSettings,
} from './adhan-config.types';

const BASE_SETTINGS: AdhanSettings = {
  general: {
    method: 'NorthAmerica',
    madhab: 'shafi',
    highLatitudeRule: 'MiddleOfTheNight',
    polarCircleResolution: 'Unresolved',
    rounding: 'Nearest',
  },
  prayers: {
    fajr: { notBefore: '03:15' },
    dhuhr: { offsetMinutes: 2 },
    maghrib: { offsetMinutes: 1 },
    isha: { notAfter: '23:00' },
  },
};

function makeService(
  versions: AdhanConfigVersionRecord[],
  periods: AdhanConfigPeriodRecord[],
) {
  const cfgValues: Record<string, unknown> = {
    'app.masjidLatitude': 49.2652047,
    'app.masjidLongitude': -122.7878735,
    'app.masjidTimezone': 'America/Vancouver',
  };
  const configService = {
    get: vi.fn((key: string) => cfgValues[key]),
  } as unknown as ConfigService;
  const prisma = {
    adhanConfigVersion: {
      findMany: vi.fn().mockResolvedValue(versions),
      findFirst: vi
        .fn()
        .mockResolvedValue(versions[versions.length - 1] ?? null),
    },
    adhanConfigPeriod: {
      findMany: vi.fn().mockResolvedValue(periods),
    },
  } as unknown as PrismaService;
  const scheduleBuilder = {
    invalidateCache: vi.fn().mockResolvedValue(undefined),
  } as unknown as ScheduleBuilderService;
  const adhanAdapter = new AdhanAdapter(configService);

  return new AdhanConfigService(
    prisma,
    scheduleBuilder,
    configService,
    adhanAdapter,
  );
}

describe('AdhanConfigService year-sweep validation', () => {
  const baseVersion: AdhanConfigVersionRecord = {
    id: 1,
    effectiveFrom: '1970-01-01',
    settings: JSON.stringify(BASE_SETTINGS),
    createdBy: 'test',
    createdAt: new Date('2026-01-01T00:00:00Z'),
  };

  it('rejects a version preview whose bounds violate 365-day prayer order', async () => {
    const service = makeService([baseVersion], []);
    const badSettings: AdhanSettings = {
      ...BASE_SETTINGS,
      prayers: {
        ...BASE_SETTINGS.prayers,
        fajr: { notBefore: '14:00' },
      },
    };

    await expect(
      service.preview({
        type: 'version',
        effectiveFrom: '2027-01-01',
        settings: JSON.stringify(badSettings),
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects a period preview whose bound conflicts with a base version bound', async () => {
    const service = makeService([baseVersion], []);

    await expect(
      service.preview({
        type: 'period',
        periodStartDate: '2027-06-01',
        periodEndDate: '2027-06-30',
        settings: JSON.stringify({
          prayers: { fajr: { notAfter: '03:00' } },
        }),
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('excludes periodId when previewing an update to an existing period', async () => {
    const existingPeriod: AdhanConfigPeriodRecord = {
      id: 7,
      label: 'Existing cap',
      startDate: '2027-06-01',
      endDate: '2027-06-30',
      settings: JSON.stringify({
        prayers: { fajr: { notAfter: '04:00' } },
      }),
      createdBy: 'test',
      createdAt: new Date('2026-06-01T00:00:00Z'),
      updatedAt: new Date('2026-06-01T00:00:00Z'),
      deletedAt: null,
    };
    const service = makeService([baseVersion], [existingPeriod]);

    // Replacing notAfter: '04:00' with notBefore: '04:30' succeeds when periodId is excluded
    const preview = await service.preview({
      type: 'period',
      periodId: 7,
      periodStartDate: '2027-06-01',
      periodEndDate: '2027-06-30',
      settings: JSON.stringify({
        prayers: { fajr: { notBefore: '04:30' } },
      }),
    });

    expect(preview.previewId).toBeTruthy();
  });
});
