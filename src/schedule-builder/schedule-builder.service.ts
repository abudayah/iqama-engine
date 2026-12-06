import { Injectable, Inject, Logger, forwardRef } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';
import { Dayjs } from 'dayjs';
import dayjs from '../dayjs';
import { AdhanAdapter, RawPrayerTimes } from '../adhan/adhan.adapter';
import { OverrideService } from '../override/override.service';
import { PrismaService } from '../prisma/prisma.service';
import { QiyamConfigService } from '../hijri-calendar/qiyam-config.service';
import {
  getHijriComponents,
  formatHijriDate,
} from '../hijri-calendar/hijri-utils';
import { hijriToGregorian } from '../hijri-calendar/calendar-override.service';
import { isDstActive } from './is-dst';
import { formatHHmm } from '../rules/time-utils';
import {
  applyIqamaGuardrail,
  FAJR_SUNRISE_BUFFER_MIN,
  toMin,
} from '../rules/iqama-guardrail';
import {
  IqamaRulesError,
  loadRuleSet,
  resolveRuleVersion,
} from '../iqama-rules/iqama-rules.resolver';
import { evaluateRule, toDayCtx } from '../iqama-rules/iqama-rules.evaluator';
import {
  IqamaRuleVersionRecord,
  IqamaTimes,
  PRAYER_NAMES,
  RuleSet,
} from '../iqama-rules/iqama-rules.types';
import { DailySchedule } from '../schedule/daily-schedule.interface';
import { resolveAdhanSettings } from '../adhan-config/adhan-config.resolver';
import type {
  AdhanConfigVersionRecord,
  AdhanConfigPeriodRecord,
} from '../adhan-config/adhan-config.types';

const HIJRI_MONTH_NAMES = [
  'Muharram',
  'Safar',
  "Rabi' al-Awwal",
  "Rabi' al-Thani",
  'Jumada al-Ula',
  'Jumada al-Akhirah',
  'Rajab',
  "Sha'ban",
  'Ramadan',
  'Shawwal',
  'Dhu al-Qidah',
  'Dhu al-Hijjah',
];

interface CalendarOverrideRow {
  hijri_year: number;
  hijri_month: number;
  length: number;
}

/**
 * Resolve effective Hijri (year, month, day, label) by applying any unified
 * platform CalendarOverride to the astronomical Hijri date.
 */
function resolveEffectiveHijri(
  dateStr: string,
  dateDayjs: Dayjs,
  overrides: Map<string, CalendarOverrideRow>,
): { year: number; month: number; day: number; label: string } {
  const astro = getHijriComponents(dateDayjs);
  if (overrides.size === 0) {
    return { ...astro, label: formatHijriDate(dateDayjs) };
  }

  // 1. If the current astronomical month has a 29-day override, day 30 belongs to the next month.
  const currentOverride = overrides.get(`${astro.year}:${astro.month}`);
  if (currentOverride && currentOverride.length === 29 && astro.day === 30) {
    const nextMonth = astro.month === 12 ? 1 : astro.month + 1;
    const nextYear = astro.month === 12 ? astro.year + 1 : astro.year;
    return {
      year: nextYear,
      month: nextMonth,
      day: 1,
      label: `${HIJRI_MONTH_NAMES[nextMonth - 1]} 1, ${nextYear}`,
    };
  }

  // 2. If the preceding Hijri month has an override, shift days of the current month accordingly.
  const prevMonth = astro.month === 1 ? 12 : astro.month - 1;
  const prevYear = astro.month === 1 ? astro.year - 1 : astro.year;
  const prevOverride = overrides.get(`${prevYear}:${prevMonth}`);
  if (prevOverride) {
    const expectedStart = dayjs(hijriToGregorian(prevYear, prevMonth, 1)).add(
      prevOverride.length,
      'day',
    );
    const diff = dayjs(dateStr).diff(expectedStart, 'day');
    if (diff === -1) {
      return {
        year: prevYear,
        month: prevMonth,
        day: prevOverride.length,
        label: `${HIJRI_MONTH_NAMES[prevMonth - 1]} ${prevOverride.length}, ${prevYear}`,
      };
    }
    if (diff >= 0 && diff < 30 && diff + 1 !== astro.day) {
      const shiftedDay = diff + 1;
      return {
        year: astro.year,
        month: astro.month,
        day: shiftedDay,
        label: `${HIJRI_MONTH_NAMES[astro.month - 1]} ${shiftedDay}, ${astro.year}`,
      };
    }
  }

  return { ...astro, label: formatHijriDate(dateDayjs) };
}

/**
 * Returns true when the effective Hijri date falls on a Qiyam night:
 * Ramadan (month 9), nights 20..29 (excluding the final night / Eid eve when
 * Ramadan has a 29-day override).
 */
function isQiyamNight(
  hijri: { year: number; month: number; day: number },
  overrides: Map<string, CalendarOverrideRow>,
): boolean {
  if (hijri.month !== 9) return false;
  const ramadanLength = overrides.get(`${hijri.year}:9`)?.length ?? 30;
  return hijri.day >= 20 && hijri.day < ramadanLength;
}

/** Cached raw Azan resolution for one YYYY-MM-DD date. */
export interface ResolvedRawDay {
  raw: RawPrayerTimes;
  effectiveMethod: string;
  azanCustomized: Partial<Record<string, boolean>>;
}

/** YYYY-MM-DD of an override boundary (Date from Prisma raw, or ISO string). */
function toYmd(v: Date | string): string {
  return (v instanceof Date ? v.toISOString() : String(v)).slice(0, 10);
}

/** Raw Azan times for each day of a Friday to Thursday window. */
type WeekWindow = { date: string; raw: RawPrayerTimes }[];

export interface BuildOptions {
  /** Evaluate these rule versions instead of the stored ones (used by the preview endpoint). */
  rules?: IqamaRuleVersionRecord[];
  /** Tenant selected by a trusted credential; defaults to the migrated primary masjid. */
  masjidId?: number;
  /** Optional shared per-day raw Azan cache (used by preview to avoid recomputing Azan twice). */
  rawTimesCache?: Map<string, ResolvedRawDay>;
}

@Injectable()
export class ScheduleBuilderService {
  private readonly logger = new Logger(ScheduleBuilderService.name);
  private readonly timezone: string;

  /**
   * In-flight build tracker — keyed by cache key ("schedule:YYYY-MM").
   *
   * When multiple concurrent requests arrive for the same uncached month,
   * only one `buildMonth()` runs; the rest await the same Promise.
   * This also closes the stale-write race: if `invalidateCache` fires and
   * deletes a key while a build is still in-flight, the in-flight entry is
   * removed from this map by `invalidateCache` so its eventual `set()` is
   * suppressed (the Promise resolves to the data but we skip the cache write).
   */
  private readonly inFlight = new Map<string, Promise<DailySchedule[]>>();
  private readonly tenantEpoch = new Map<number, number>();
  private globalEpoch = 0;

  constructor(
    private readonly adhanAdapter: AdhanAdapter,
    @Inject(forwardRef(() => OverrideService))
    private readonly overrideService: OverrideService,
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly qiyamConfigService: QiyamConfigService,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
  ) {
    this.timezone = this.configService.get<string>('app.masjidTimezone')!;
  }

  /** Load all adhan config versions and active periods from DB. */
  private async loadAdhanConfig(): Promise<{
    versions: AdhanConfigVersionRecord[];
    periods: AdhanConfigPeriodRecord[];
  }> {
    const [versions, periods] = await Promise.all([
      this.prisma.adhanConfigVersion.findMany({
        orderBy: { effectiveFrom: 'asc' },
      }),
      this.prisma.adhanConfigPeriod.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    return {
      versions: versions,
      periods: periods,
    };
  }

  /**
   * Build the full array of DailySchedule objects for a given month.
   * @param yearMonth - "YYYY-MM" string
   */
  async buildMonth(
    yearMonth: string,
    opts?: BuildOptions,
  ): Promise<DailySchedule[]> {
    const masjidId = opts?.masjidId ?? 1;
    const prismaWithMasjid = this.prisma as unknown as {
      masjid?: {
        findUnique?: (args: { where: { id: number } }) => Promise<{
          timezone: string;
          latitude: number;
          longitude: number;
          isActive: boolean;
        } | null>;
      };
    };
    const masjid = await prismaWithMasjid.masjid?.findUnique?.({
      where: { id: masjidId },
    });
    if (prismaWithMasjid.masjid?.findUnique && (!masjid || !masjid.isActive)) {
      throw new Error('Masjid is missing or inactive');
    }
    // Legacy/default tenant calls remain compatible with existing deployments and
    // isolated unit tests; partner calls always supply masjidId and must resolve a row.
    const tz = masjid?.timezone ?? this.timezone;
    const location = {
      latitude:
        masjid?.latitude ??
        this.configService.get<number>('app.masjidLatitude')!,
      longitude:
        masjid?.longitude ??
        this.configService.get<number>('app.masjidLongitude')!,
      timezone: tz,
    };

    const ruleRows: IqamaRuleVersionRecord[] =
      opts?.rules ??
      (await this.prisma.iqamaRuleVersion.findMany({
        where: { masjidId },
        orderBy: { effectiveFrom: 'asc' },
      }));
    const ruleSetCache = new Map<number, RuleSet>();
    /**
     * Rule set for a date: the version with the greatest effectiveFrom <= date;
     * dates before the first version use the earliest one. No silent fallback:
     * no versions at all, or stored rules that fail validation, throw an
     * IqamaRulesError (HTTP 500 with a code) and are logged.
     */
    const ruleSetFor = (date: string): RuleSet => {
      try {
        const row = resolveRuleVersion(date, ruleRows);
        if (!row) {
          throw new IqamaRulesError(
            'IQAMA_RULES_MISSING',
            `No IqamaRuleVersion exists (needed for ${date}). Run the seed or add a version.`,
          );
        }
        let rules = ruleSetCache.get(row.id);
        if (!rules) {
          rules = loadRuleSet(row);
          ruleSetCache.set(row.id, rules);
        }
        return rules;
      } catch (e) {
        if (e instanceof IqamaRulesError) {
          this.logger.error(`[iqama rules] ${e.code}: ${e.message}`);
        }
        throw e;
      }
    };

    // Load adhan config once per month build
    const adhanConfig = await this.loadAdhanConfig();

    // Determine the number of days in the month
    const daysInMonth = dayjs.tz(`${yearMonth}-01`, tz).daysInMonth();

    // Pre-fetch all SpecialPrayer records whose date falls in this month
    // so we don't query per-day inside the loop.
    const monthStart = `${yearMonth}-01`;
    const monthEnd = `${yearMonth}-${String(daysInMonth).padStart(2, '0')}`;
    const specialPrayers = await this.prisma.specialPrayer.findMany({
      where: { masjidId, date: { gte: monthStart, lte: monthEnd } },
    });
    // Build a map: date → { prayer1, prayer2? } for O(1) lookup on Eid Day 1 only.
    // Salat al-Eid is only performed on Day 1 (1st Shawwal / 10th Dhul-Hijjah).
    // Saved dates are authoritative (not gated by astronomical Eid calculation),
    // and unconfigured Eid days omit placeholder times rather than publishing fake values.
    const eidByDate = new Map<string, { prayer1: string; prayer2?: string }>();
    for (const sp of specialPrayers) {
      const prayers = JSON.parse(sp.prayers) as {
        label: string;
        time: string;
      }[];
      const p1 =
        prayers.find((p) => p.label === '1st Eid Prayer')?.time ??
        prayers[0]?.time;
      const p2 =
        prayers.find((p) => p.label === '2nd Eid Prayer')?.time ??
        prayers[1]?.time;
      if (p1) {
        eidByDate.set(sp.date, { prayer1: p1, ...(p2 ? { prayer2: p2 } : {}) });
      }
    }

    // Load unified platform CalendarOverride records for Hijri year(s) overlapping this month.
    const firstDay = dayjs.tz(`${yearMonth}-01`, tz);
    const hijriYear = getHijriComponents(firstDay).year;
    const calendarOverrideRows: CalendarOverrideRow[] =
      (await this.prisma.calendarOverride?.findMany({
        where: {
          hijri_year: { in: [hijriYear - 1, hijriYear, hijriYear + 1] },
        },
        select: { hijri_year: true, hijri_month: true, length: true },
      })) ?? [];
    const calendarOverrides = new Map<string, CalendarOverrideRow>(
      calendarOverrideRows.map((o) => [`${o.hijri_year}:${o.hijri_month}`, o]),
    );

    // One overrides query per month (not per day), already ordered createdAt DESC.
    const monthOverrides = await this.overrideService.getOverridesForRange(
      monthStart,
      monthEnd,
      masjidId,
    );

    const schedules: DailySchedule[] = [];

    const qiyamConfig = await this.qiyamConfigService.getForYear(
      hijriYear,
      masjidId,
    );

    // Memoize resolveRawTimes per YYYY-MM-DD so each day in the month + flanking
    // Fri–Thu weekly window is calculated once instead of twice.
    const rawCache = opts?.rawTimesCache ?? new Map<string, ResolvedRawDay>();
    const getRawTimes = (date: string): ResolvedRawDay => {
      const cached = rawCache.get(date);
      if (cached) return cached;
      const computed = this.resolveRawTimes(date, tz, adhanConfig, location);
      rawCache.set(date, computed);
      return computed;
    };

    // Pre-compute weekly contexts once per ISO week rather than once per day.
    // Days in the same week share the same Friday→Thursday window, so computing
    // the context 7× per week is wasteful.  Key = the ISO date of the Friday
    // that starts that week.
    const weeklyCtxCache = new Map<string, WeekWindow>();

    const getWeeklyCtx = (date: string): WeekWindow => {
      const d = dayjs.tz(date, tz);
      const dayOfWeek = d.day(); // 0 Sun … 5 Fri … 6 Sat
      const daysSinceFriday = (dayOfWeek + 2) % 7;
      const weekFridayKey = d
        .subtract(daysSinceFriday, 'day')
        .format('YYYY-MM-DD');

      const cached = weeklyCtxCache.get(weekFridayKey);
      if (cached) return cached;

      const ctx = this.buildWeeklyContext(
        date,
        tz,
        adhanConfig,
        location,
        rawCache,
      );
      weeklyCtxCache.set(weekFridayKey, ctx);
      return ctx;
    };

    for (let day = 1; day <= daysInMonth; day++) {
      const date = `${yearMonth}-${String(day).padStart(2, '0')}`;

      // (a) Get raw prayer times for this day (config-resolved when configured).
      const { raw, effectiveMethod, azanCustomized } = getRawTimes(date);

      // (b) Overrides covering this day (fetched once per month above)
      const overrides = monthOverrides.filter(
        (o) => toYmd(o.startDate) <= date && toYmd(o.endDate) >= date,
      );

      // (c) Get the weekly context (Friday→Thursday window) for FR3-W / FR4-W.
      //     Reuse the cached result when multiple days share the same week.
      const weeklyCtx = getWeeklyCtx(date);

      // (d) Compute iqama times from the stored rule set (base -> modifiers).
      const ruleSet = ruleSetFor(date);
      const iqamaTimes = this.computeIqama(ruleSet, date, raw, weeklyCtx);

      // (e) Build rawAzanMap for OFFSET override calculations
      const rawAzanMap: Record<string, Dayjs> = {
        fajr: raw.fajr,
        dhuhr: raw.dhuhr,
        asr: raw.asr,
        maghrib: raw.maghrib,
        isha: raw.isha,
      };

      // Apply overrides (FR6)
      const { iqamaTimes: overridden, hasOverrides } =
        this.overrideService.applyOverrides(rawAzanMap, iqamaTimes, overrides);

      // Hard guardrail on every path (rules AND overrides): min gap after Azan,
      // and Fajr ends >= 60 min before sunrise.
      const finalIqama = { ...overridden };
      const clamped: Partial<Record<string, boolean>> = {};
      for (const key of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const) {
        const g = applyIqamaGuardrail(
          overridden[key],
          rawAzanMap[key],
          key === 'fajr' ? raw.sunrise : undefined,
          ruleSet[key].rounding?.mode === 'FLOOR',
        );
        finalIqama[key] = g.iqama;
        clamped[key] = g.clamped;
      }
      // Fajr clash: Azan + 3 pushed Fajr past sunrise - 60 (the gap wins, but flag it).
      const fajrConflict =
        toMin(finalIqama.fajr) >
        toMin(formatHHmm(raw.sunrise)) - FAJR_SUNRISE_BUFFER_MIN;

      // (f) Build the DailySchedule object
      const dateDayjs = dayjs.tz(date, tz);
      const effectiveHijri = resolveEffectiveHijri(
        date,
        dateDayjs,
        calendarOverrides,
      );

      // Saved SpecialPrayer dates are authoritative (Day 1 only, no placeholders).
      const eidEntry = eidByDate.get(date);

      const schedule: DailySchedule = {
        date,
        timezone: tz,
        hijri_date: effectiveHijri.label,
        hijri_day: effectiveHijri.day,
        hijri_month: effectiveHijri.month,
        day_of_week: dateDayjs.format('dddd'),
        is_dst: isDstActive(date, tz),
        ...(fajrConflict ? { iqama_conflict: true } : {}),
        fajr: {
          azan: formatHHmm(raw.fajr),
          iqama: finalIqama.fajr,
          ...(azanCustomized['fajr'] ? { azan_customized: true } : {}),
          ...(clamped['fajr'] ? { iqama_clamped: true } : {}),
          ...(fajrConflict ? { iqama_conflict: true } : {}),
        },
        sunrise: formatHHmm(raw.sunrise),
        dhuhr: {
          azan: formatHHmm(raw.dhuhr),
          iqama: finalIqama.dhuhr,
          ...(azanCustomized['dhuhr'] ? { azan_customized: true } : {}),
          ...(clamped['dhuhr'] ? { iqama_clamped: true } : {}),
        },
        asr: {
          azan: formatHHmm(raw.asr),
          iqama: finalIqama.asr,
          ...(azanCustomized['asr'] ? { azan_customized: true } : {}),
          ...(clamped['asr'] ? { iqama_clamped: true } : {}),
        },
        asr_hanafi: formatHHmm(raw.asrHanafi ?? raw.asr),
        maghrib: {
          azan: formatHHmm(raw.maghrib),
          iqama: finalIqama.maghrib,
          ...(azanCustomized['maghrib'] ? { azan_customized: true } : {}),
          ...(clamped['maghrib'] ? { iqama_clamped: true } : {}),
        },
        isha: {
          azan: formatHHmm(raw.isha),
          iqama: finalIqama.isha,
          ...(azanCustomized['isha'] ? { azan_customized: true } : {}),
          ...(clamped['isha'] ? { iqama_clamped: true } : {}),
        },
        ...(eidEntry
          ? {
              eid_prayer_1: eidEntry.prayer1,
              ...(eidEntry.prayer2 ? { eid_prayer_2: eidEntry.prayer2 } : {}),
            }
          : {}),
        ...(qiyamConfig && isQiyamNight(effectiveHijri, calendarOverrides)
          ? { qiyam_time: qiyamConfig.start_time }
          : {}),
        metadata: {
          calculation_method: effectiveMethod,
          has_overrides: hasOverrides,
        },
      };

      schedules.push(schedule);
    }

    return schedules;
  }

  /**
   * Raw Azan times for one date: config-resolved when an Adhan config exists,
   * legacy hard-coded adapter otherwise (or if the resolver throws).
   * Used for both the daily and the weekly (Fri→Thu) calculations.
   */
  private resolveRawTimes(
    date: string,
    tz: string,
    adhanConfig: {
      versions: AdhanConfigVersionRecord[];
      periods: AdhanConfigPeriodRecord[];
    },
    location: { latitude: number; longitude: number; timezone: string },
  ): {
    raw: RawPrayerTimes;
    effectiveMethod: string;
    azanCustomized: Partial<Record<string, boolean>>;
  } {
    // Local noon in the masjid timezone so the adhan library gets the right
    // calendar date regardless of the server's system timezone.
    const dateObj = dayjs.tz(`${date}T12:00:00`, tz).toDate();
    const azanCustomized: Partial<Record<string, boolean>> = {};
    if (adhanConfig.versions.length > 0) {
      try {
        const resolved = resolveAdhanSettings(
          date,
          adhanConfig.versions,
          adhanConfig.periods,
        );
        const raw = this.adhanAdapter.getPrayerTimesFromConfig(
          dateObj,
          resolved,
          location,
        );
        for (const key of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) {
          azanCustomized[key] =
            (resolved.perPrayer[key as keyof typeof resolved.perPrayer]
              ?.offsetMinutes ?? 0) !== 0 ||
            raw.azanClamped[key as keyof typeof raw.azanClamped] === true;
        }
        return {
          raw,
          effectiveMethod: resolved.general.method,
          azanCustomized,
        };
      } catch {
        // Fall through to the legacy adapter (shouldn't happen with seed)
      }
    }
    return {
      raw: this.adhanAdapter.getPrayerTimes(dateObj, location),
      effectiveMethod: 'ISNA',
      azanCustomized: {},
    };
  }

  /**
   * Build the Friday to Thursday window of raw Azan times for a given date.
   *
   * The week window runs from the most recent Friday (inclusive) through the
   * following Thursday (inclusive), i.e. 7 days.  This is the canonical
   * Islamic week used for announcing fixed Fajr and Isha Iqama times.
   *
   * dayjs day-of-week: 0 = Sunday … 5 = Friday … 6 = Saturday
   */
  private buildWeeklyContext(
    date: string,
    tz: string,
    adhanConfig: {
      versions: AdhanConfigVersionRecord[];
      periods: AdhanConfigPeriodRecord[];
    },
    location: { latitude: number; longitude: number; timezone: string },
    rawCache?: Map<string, ResolvedRawDay>,
  ): WeekWindow {
    const d = dayjs.tz(date, tz);

    // Find the Friday that starts this week.
    // dayjs .day() → 0 Sun, 1 Mon, 2 Tue, 3 Wed, 4 Thu, 5 Fri, 6 Sat
    const dayOfWeek = d.day(); // 0–6
    // Days since last Friday: Fri=0, Sat=1, Sun=2, Mon=3, Tue=4, Wed=5, Thu=6
    const daysSinceFriday = (dayOfWeek + 2) % 7;
    const weekStart = d.subtract(daysSinceFriday, 'day'); // Friday

    const rawWeek: WeekWindow = [];

    for (let i = 0; i < 7; i++) {
      const weekDate = weekStart.add(i, 'day');
      // Use the same pattern as the main calculation to ensure timezone consistency
      const weekDateStr = weekDate.format('YYYY-MM-DD');
      let resolved = rawCache?.get(weekDateStr);
      if (!resolved) {
        resolved = this.resolveRawTimes(weekDateStr, tz, adhanConfig, location);
        rawCache?.set(weekDateStr, resolved);
      }
      rawWeek.push({ date: weekDateStr, raw: resolved.raw });
    }

    return rawWeek;
  }

  /** Rules from the stored rule set (base -> modifiers); overrides/guardrails come after. */
  private computeIqama(
    rules: RuleSet,
    date: string,
    raw: RawPrayerTimes,
    week: WeekWindow,
  ): IqamaTimes {
    const out = {} as IqamaTimes;
    for (const p of PRAYER_NAMES) {
      const ctx = (d: string, r: RawPrayerTimes) =>
        toDayCtx(d, r[p], p === 'fajr' ? r.sunrise : undefined);
      out[p] = evaluateRule(
        rules[p],
        ctx(date, raw),
        week.map((w) => ctx(w.date, w.raw)),
      );
    }
    return out;
  }

  async getMonth(yearMonth: string, masjidId = 1): Promise<DailySchedule[]> {
    const globalEpoch = this.globalEpoch;
    const tenantEpoch = this.tenantEpoch.get(masjidId) ?? 0;
    const cacheKey = `schedule:${masjidId}:g${globalEpoch}:t${tenantEpoch}:${yearMonth}`;

    // 1. Cache hit — return immediately.
    const cached = await this.cacheManager.get<DailySchedule[]>(cacheKey);
    if (cached) {
      return cached;
    }

    // 2. Already building this month — join the in-flight promise instead of
    //    starting a second redundant build (thundering-herd protection).
    const existing = this.inFlight.get(cacheKey);
    if (existing) {
      return existing;
    }

    // 3. Start a new build and register it so concurrent callers can share it.
    const build = this.buildMonth(yearMonth, { masjidId })
      .then(async (schedules) => {
        // Only write to cache if this build is still the "current" one for this
        // key.  If invalidateCache() ran while we were building, it will have
        // removed this entry from inFlight — in that case we skip the set() so
        // the stale result never lands in cache.
        if (this.inFlight.get(cacheKey) === build) {
          await this.cacheManager.set(cacheKey, schedules);
        }
        return schedules;
      })
      .finally(() => {
        if (this.inFlight.get(cacheKey) === build) {
          this.inFlight.delete(cacheKey);
        }
      });

    // Store *before* awaiting so any concurrent callers that arrive while
    // buildMonth is running will find and share this promise.
    this.inFlight.set(cacheKey, build);

    return build;
  }

  /**
   * Invalidate cache for affected months when overrides or special prayers change.
   * Called by admin operations.
   *
   * Also removes any in-flight build promises for the affected months so that
   * a build which started before this invalidation cannot write stale data back
   * into the cache after the invalidation completes.
   */
  async invalidateCache(
    _startDate?: string,
    _endDate?: string,
    masjidId = 1,
  ): Promise<void> {
    // Epoch-based invalidation is O(1), covers every month and suppresses stale
    // in-flight results because subsequent requests use a different cache key.
    if (masjidId === 0) {
      this.globalEpoch++;
      this.inFlight.clear();
      return;
    }
    this.tenantEpoch.set(masjidId, (this.tenantEpoch.get(masjidId) ?? 0) + 1);
    const prefix = `schedule:${masjidId}:`;
    for (const key of this.inFlight.keys()) {
      if (key.startsWith(prefix)) this.inFlight.delete(key);
    }
  }
}
