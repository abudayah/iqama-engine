/**
 * Property-Based Tests for ScheduleBuilderService — Qiyam injection
 *
 * Feature: ramadan-eid-admin-redesign
 *
 * **Validates: Requirements 9.1, 9.3, 12.2**
 */

import * as fc from 'fast-check';
import type { Mocked } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import dayjs from '../dayjs';
import { ScheduleBuilderService } from './schedule-builder.service';
import { AdhanAdapter } from '../adhan/adhan.adapter';
import { OverrideService } from '../override/override.service';
import { PrismaService } from '../prisma/prisma.service';
import { QiyamConfigService } from '../hijri-calendar/qiyam-config.service';
import { versionRow } from '../iqama-rules/testing';

/**
 * Generates valid HH:mm time strings (00:00–23:59).
 */
const validHHmmArbitrary = fc
  .tuple(fc.integer({ min: 0, max: 23 }), fc.integer({ min: 0, max: 59 }))
  .map(
    ([h, m]) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
  );

describe('ScheduleBuilderService — Property-Based Tests', () => {
  let service: ScheduleBuilderService;
  let qiyamConfigService: Mocked<QiyamConfigService>;

  beforeEach(async () => {
    const tz = 'America/Vancouver';

    const mockAdhanAdapter = {
      getPrayerTimes: vi.fn().mockReturnValue({
        fajr: dayjs.tz('2026-03-01 04:00', tz),
        sunrise: dayjs.tz('2026-03-01 06:00', tz),
        dhuhr: dayjs.tz('2026-03-01 13:00', tz),
        asr: dayjs.tz('2026-03-01 16:30', tz),
        maghrib: dayjs.tz('2026-03-01 19:30', tz),
        isha: dayjs.tz('2026-03-01 21:00', tz),
      }),
    };

    const mockOverrideService = {
      getOverridesForRange: vi.fn().mockResolvedValue([]),
      applyOverrides: vi.fn().mockReturnValue({
        iqamaTimes: {
          fajr: '04:15',
          dhuhr: '13:15',
          asr: '16:45',
          maghrib: '19:35',
          isha: '21:15',
        },
        hasOverrides: false,
      }),
    };

    const mockConfigService = {
      get: vi.fn().mockReturnValue('America/Vancouver'),
    };

    const mockPrismaService = {
      specialPrayer: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      adhanConfigVersion: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      iqamaRuleVersion: {
        findMany: vi.fn().mockResolvedValue([versionRow(1, '2026-01-01')]),
      },
      adhanConfigPeriod: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    };

    const mockQiyamConfigService = {
      getForYear: vi.fn().mockResolvedValue(null),
    };

    const mockCacheManager = {
      get: vi.fn().mockResolvedValue(null),
      set: vi.fn().mockResolvedValue(undefined),
      del: vi.fn().mockResolvedValue(undefined),
      store: {
        reset: vi.fn().mockResolvedValue(undefined),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleBuilderService,
        { provide: AdhanAdapter, useValue: mockAdhanAdapter },
        { provide: OverrideService, useValue: mockOverrideService },
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: ConfigService, useValue: mockConfigService },
        { provide: QiyamConfigService, useValue: mockQiyamConfigService },
        { provide: CACHE_MANAGER, useValue: mockCacheManager },
      ],
    }).compile();

    service = module.get<ScheduleBuilderService>(ScheduleBuilderService);
    qiyamConfigService = module.get(QiyamConfigService);
  });

  /**
   * Property 2: Schedule injection preserves start_time exactly
   *
   * For any valid HH:mm start time stored in QiyamConfig,
   * ScheduleBuilderService.buildMonth SHALL inject the identical string value
   * as qiyam_time on every date that falls on Hijri days 20–29 of month 9,
   * and SHALL NOT inject qiyam_time on any other day.
   *
   * **Validates: Requirements 9.1, 9.3, 12.2**
   *
   * Uses Gregorian month 2026-03 which spans Hijri 1447/9/12 through 1447/9/30:
   *   - Hijri 9/20 = 2026-03-09 (index 8)
   *   - Hijri 9/29 = 2026-03-18 (index 17)
   *   - Hijri 9/19 = 2026-03-08 (index 7)  — NOT qualifying
   *   - Hijri 9/30 = 2026-03-19 (index 18) — NOT qualifying
   */
  it('Property 2: injects exact start_time as qiyam_time on qualifying Ramadan nights only', async () => {
    await fc.assert(
      fc.asyncProperty(validHHmmArbitrary, async (startTime) => {
        // Mock QiyamConfigService to return the generated start time
        qiyamConfigService.getForYear.mockResolvedValue({
          hijri_year: 1447,
          start_time: startTime,
        });

        const schedules = await service.buildMonth('2026-03');

        // Qualifying days: 2026-03-09 (index 8) through 2026-03-18 (index 17)
        // These are Hijri 1447/9/20 through 1447/9/29
        for (let idx = 0; idx < schedules.length; idx++) {
          const day = idx + 1; // 1-based day of March
          const isQualifying = day >= 9 && day <= 18;

          if (isQualifying) {
            if (schedules[idx].qiyam_time !== startTime) {
              return false;
            }
          } else {
            if (schedules[idx].qiyam_time !== undefined) {
              return false;
            }
          }
        }

        return true;
      }),
      { numRuns: 100 },
    );
  });
});
