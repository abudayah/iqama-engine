/**
 * Test helpers: the real adhan adapter, rules, overrides and schedule builder,
 * with Prisma replaced by an in-memory fake. Used by the Phase 2 specs.
 */
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { AdhanAdapter } from '../adhan/adhan.adapter';
import { QiyamConfigService } from '../hijri-calendar/qiyam-config.service';
import { OverrideService } from '../override/override.service';
import { PrismaService } from '../prisma/prisma.service';
import { ScheduleBuilderService } from '../schedule-builder/schedule-builder.service';
import { IqamaRulesService } from './iqama-rules.service';
import { DEFAULT_RULE_SET } from './iqama-rules.seed';
import { IqamaRuleVersionRecord, RuleSet } from './iqama-rules.types';

export const TEST_TZ = 'Etc/GMT+7';
/** effectiveFrom of the default test version (same as the seeded version 1). */
export const TEST_V1_DATE = '2026-11-13';

export const versionRow = (
  id: number,
  effectiveFrom: string,
  rules: RuleSet = DEFAULT_RULE_SET,
): IqamaRuleVersionRecord => ({
  id,
  effectiveFrom,
  settings: JSON.stringify(rules),
  reason: null,
  createdBy: 'test',
  createdAt: new Date(),
});

/** The historical seed settings plus the legacy summer Isha period. Pass
 * unified2027=true to add the effective 2027 version and retain only 2026. */
export function defaultAdhanConfig(unified2027 = false) {
  const settings = JSON.stringify({
    general: {
      method: 'NorthAmerica',
      madhab: 'shafi',
      highLatitudeRule: 'TwilightAngle',
      polarCircleResolution: 'Unresolved',
      rounding: 'Nearest',
    },
    prayers: {},
  });
  const unifiedSettings = JSON.stringify({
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
  });
  const versions = [
    {
      id: 1,
      effectiveFrom: '1970-01-01',
      settings,
      createdBy: 'test',
      createdAt: new Date(),
    },
    ...(unified2027
      ? [
          {
            id: 2,
            effectiveFrom: '2027-01-01',
            settings: unifiedSettings,
            createdBy: 'test',
            createdAt: new Date(),
          },
        ]
      : []),
  ];
  const allSummerPeriods = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    label: `Summer Isha Adjustment ${2026 + i}`,
    startDate: `${2026 + i}-05-01`,
    endDate: `${2026 + i}-07-31`,
    settings: JSON.stringify({ prayers: { isha: { offsetMinutes: -6 } } }),
    createdBy: 'test',
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
  }));
  const periods = unified2027
    ? allSummerPeriods.filter(
        (period) => period.startDate.slice(0, 4) === '2026',
      )
    : allSummerPeriods;
  return { versions, periods };
}

export async function makeStack(opts: {
  rows?: IqamaRuleVersionRecord[];
  /** Use the seeded Azan config (config-resolved times) instead of the legacy adapter. */
  adhanConfig?: boolean;
  /** Add the 2027 unified timetable version and retain only the historical 2026 summer period. */
  unified2027?: boolean;
  /** Masjid timezone (default: UTC-7 all year). */
  tz?: string;
  /** Rows returned by the override query. */
  overrides?: unknown[];
  /** Optional masjid metadata map for prisma.masjid.findUnique. */
  masjids?: Record<
    number,
    { name: string; timezone?: string; isActive?: boolean }
  >;
}) {
  const adhan = opts.adhanConfig
    ? defaultAdhanConfig(opts.unified2027)
    : { versions: [], periods: [] };
  const rows: (IqamaRuleVersionRecord & { masjidId?: number })[] =
    opts.rows ?? [versionRow(1, TEST_V1_DATE)];
  const cfg: Record<string, unknown> = {
    'app.masjidLatitude': 49.2652047,
    'app.masjidLongitude': -122.7878735,
    'app.masjidTimezone': opts.tz ?? TEST_TZ,
  };
  const iqamaRuleVersion = {
    findMany: vi.fn((args?: { where?: { masjidId?: number } }) => {
      const targetMasjidId = args?.where?.masjidId ?? 1;
      return Promise.resolve(
        [...rows]
          .filter((r) => (r.masjidId ?? 1) === targetMasjidId)
          .sort(
            (a, b) =>
              a.effectiveFrom.localeCompare(b.effectiveFrom) || a.id - b.id,
          ),
      );
    }),
    findFirst: vi.fn((args?: { where?: { masjidId?: number } }) => {
      const targetMasjidId = args?.where?.masjidId ?? 1;
      const latest = [...rows]
        .filter((r) => (r.masjidId ?? 1) === targetMasjidId)
        .sort((a, b) => b.id - a.id)[0];
      return Promise.resolve(latest ? { id: latest.id } : null);
    }),
    create: vi.fn(
      ({
        data,
      }: {
        data: {
          masjidId?: number;
          effectiveFrom: string;
          settings: string;
          createdBy: string;
          reason?: string | null;
        };
      }) => {
        const row = {
          id: rows.length + 1,
          createdAt: new Date(),
          masjidId: data.masjidId ?? 1,
          ...data,
        };
        rows.push(row);
        return Promise.resolve(row);
      },
    ),
  };
  const masjid = opts.masjids
    ? {
        findUnique: vi.fn(({ where: { id } }: { where: { id: number } }) => {
          const entry = opts.masjids?.[id];
          return Promise.resolve(
            entry
              ? {
                  id,
                  name: entry.name,
                  timezone: entry.timezone ?? opts.tz ?? TEST_TZ,
                  isActive: entry.isActive ?? true,
                }
              : null,
          );
        }),
      }
    : undefined;
  const prisma = {
    $queryRaw: vi.fn().mockResolvedValue(opts.overrides ?? []),
    specialPrayer: { findMany: vi.fn().mockResolvedValue([]) },
    adhanConfigVersion: {
      findMany: vi.fn().mockResolvedValue(adhan.versions),
    },
    adhanConfigPeriod: { findMany: vi.fn().mockResolvedValue(adhan.periods) },
    iqamaRuleVersion,
    ...(masjid ? { masjid } : {}),
  };
  const module = await Test.createTestingModule({
    providers: [
      ScheduleBuilderService,
      IqamaRulesService,
      AdhanAdapter,
      OverrideService,
      { provide: PrismaService, useValue: prisma },
      { provide: ConfigService, useValue: { get: (k: string) => cfg[k] } },
      {
        provide: QiyamConfigService,
        useValue: { getForYear: vi.fn().mockResolvedValue(null) },
      },
      { provide: CACHE_MANAGER, useValue: {} },
    ],
  }).compile();
  return {
    builder: module.get(ScheduleBuilderService),
    service: module.get(IqamaRulesService),
    prisma,
    rows,
  };
}

/** Freeze only `new Date()`; timers stay real so async code keeps working. */
export function freezeDate(iso: string): void {
  vi.useFakeTimers({
    now: new Date(iso),
    toFake: ['Date'],
  });
}
