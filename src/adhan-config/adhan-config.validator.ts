/**
 * adhan-config.validator.ts
 *
 * Schema validation, cross-field checks, and year-sweep sanity check.
 */

import { ADHAN_CATALOG } from './adhan-catalog';
import type {
  AdhanSettings,
  PartialAdhanSettings,
  GeneralSettings,
  PrayerSettings,
  PrayerKey,
  ResolvedPrayerParams,
} from './adhan-config.types';

export interface ValidationIssue {
  field: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface ValidationResult {
  valid: boolean; // false if any error exists
  issues: ValidationIssue[];
}

// ─── Constants ────────────────────────────────────────────────────────────────

const VALID_METHODS = new Set(ADHAN_CATALOG.methods.map((m) => m.name));
const VALID_MADHAB = new Set(ADHAN_CATALOG.madhabValues);
const VALID_HIGH_LAT = new Set(ADHAN_CATALOG.highLatitudeRuleValues);
const VALID_ROUNDING = new Set(ADHAN_CATALOG.roundingValues);
const VALID_SHAFAQ = new Set(ADHAN_CATALOG.shafaqValues);
const VALID_POLAR = new Set(ADHAN_CATALOG.polarCircleResolutionValues);
const VALID_PRAYERS: PrayerKey[] = [
  'fajr',
  'sunrise',
  'dhuhr',
  'asr',
  'maghrib',
  'isha',
];

const ANGLE_MIN = 10;
const ANGLE_MAX = 22;
const OFFSET_MAX_HARD = 60;
const OFFSET_WARN = 10;
const ISHA_INTERVAL_MAX = 180;
const OFFSET_MIN_HARD = -OFFSET_MAX_HARD;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function err(field: string, message: string): ValidationIssue {
  return { field, severity: 'error', message };
}

function warn(field: string, message: string): ValidationIssue {
  return { field, severity: 'warning', message };
}

// ─── General settings validation ──────────────────────────────────────────────

function validateGeneral(
  g: GeneralSettings,
  prefix = 'general',
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!VALID_METHODS.has(g.method))
    issues.push(err(`${prefix}.method`, `Unknown method: ${g.method}`));
  if (!VALID_MADHAB.has(g.madhab))
    issues.push(err(`${prefix}.madhab`, `Unknown madhab: ${g.madhab}`));
  if (!VALID_HIGH_LAT.has(g.highLatitudeRule))
    issues.push(
      err(
        `${prefix}.highLatitudeRule`,
        `Unknown highLatitudeRule: ${g.highLatitudeRule}`,
      ),
    );
  if (!VALID_ROUNDING.has(g.rounding))
    issues.push(err(`${prefix}.rounding`, `Unknown rounding: ${g.rounding}`));
  if (!VALID_POLAR.has(g.polarCircleResolution))
    issues.push(
      err(
        `${prefix}.polarCircleResolution`,
        `Unknown polarCircleResolution: ${g.polarCircleResolution}`,
      ),
    );

  if (g.shafaq !== undefined) {
    if (!VALID_SHAFAQ.has(g.shafaq))
      issues.push(err(`${prefix}.shafaq`, `Unknown shafaq: ${g.shafaq}`));
    if (g.method !== 'MoonsightingCommittee')
      issues.push(
        err(
          `${prefix}.shafaq`,
          'shafaq is only valid with MoonsightingCommittee',
        ),
      );
  }

  return issues;
}

// ─── Prayer settings validation ───────────────────────────────────────────────

function validatePrayerSettings(
  prayer: PrayerKey,
  ps: PrayerSettings,
  prefix: string,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (ps.method !== undefined && !VALID_METHODS.has(ps.method))
    issues.push(err(`${prefix}.method`, `Unknown method: ${ps.method}`));

  if (ps.fajrAngle !== undefined) {
    if (prayer !== 'fajr')
      issues.push(err(`${prefix}.fajrAngle`, 'fajrAngle only applies to fajr'));
    if (ps.fajrAngle < ANGLE_MIN || ps.fajrAngle > ANGLE_MAX)
      issues.push(
        err(
          `${prefix}.fajrAngle`,
          `Fajr angle must be ${ANGLE_MIN}–${ANGLE_MAX}°`,
        ),
      );
  }

  if (ps.ishaAngle !== undefined && ps.ishaInterval !== undefined)
    issues.push(
      err(`${prefix}`, 'ishaAngle and ishaInterval are mutually exclusive'),
    );

  if (ps.ishaAngle !== undefined) {
    if (prayer !== 'isha')
      issues.push(err(`${prefix}.ishaAngle`, 'ishaAngle only applies to isha'));
    if (ps.ishaAngle < ANGLE_MIN || ps.ishaAngle > ANGLE_MAX)
      issues.push(
        err(
          `${prefix}.ishaAngle`,
          `Isha angle must be ${ANGLE_MIN}–${ANGLE_MAX}°`,
        ),
      );
  }

  if (ps.ishaInterval !== undefined) {
    if (prayer !== 'isha')
      issues.push(
        err(`${prefix}.ishaInterval`, 'ishaInterval only applies to isha'),
      );
    if (ps.ishaInterval < 0 || ps.ishaInterval > ISHA_INTERVAL_MAX)
      issues.push(
        err(
          `${prefix}.ishaInterval`,
          `ishaInterval must be 0–${ISHA_INTERVAL_MAX}`,
        ),
      );
  }

  if (ps.maghribAngle !== undefined) {
    if (prayer !== 'maghrib')
      issues.push(
        err(`${prefix}.maghribAngle`, 'maghribAngle only applies to maghrib'),
      );
    if (ps.maghribAngle < ANGLE_MIN || ps.maghribAngle > ANGLE_MAX)
      issues.push(
        err(
          `${prefix}.maghribAngle`,
          `Maghrib angle must be ${ANGLE_MIN}–${ANGLE_MAX}°`,
        ),
      );
  }

  const timeBounds = [
    ['notBefore', ps.notBefore],
    ['notAfter', ps.notAfter],
  ] as const;
  for (const [field, value] of timeBounds) {
    if (
      value !== undefined &&
      value !== null &&
      !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
    ) {
      issues.push(
        err(
          `${prefix}.${field}`,
          `${field} must be a valid 24-hour HH:mm time (00:00–23:59)`,
        ),
      );
    }
  }
  if (
    ps.notBefore != null &&
    ps.notAfter != null &&
    /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(ps.notBefore) &&
    /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(ps.notAfter) &&
    ps.notBefore > ps.notAfter
  ) {
    issues.push(err(`${prefix}`, 'notBefore must be on or before notAfter'));
  }

  if (ps.offsetMinutes !== undefined) {
    if (!Number.isInteger(ps.offsetMinutes))
      issues.push(
        err(`${prefix}.offsetMinutes`, 'offsetMinutes must be an integer'),
      );
    if (
      ps.offsetMinutes < OFFSET_MIN_HARD ||
      ps.offsetMinutes > OFFSET_MAX_HARD
    )
      issues.push(
        err(
          `${prefix}.offsetMinutes`,
          `Offset must be between ${OFFSET_MIN_HARD} and ${OFFSET_MAX_HARD} minutes`,
        ),
      );
    else if (Math.abs(ps.offsetMinutes) > OFFSET_WARN)
      issues.push(
        warn(
          `${prefix}.offsetMinutes`,
          `Offset of ${ps.offsetMinutes} min is large (>${OFFSET_WARN} min)`,
        ),
      );
  }

  return issues;
}

// ─── Full AdhanSettings validation ────────────────────────────────────────────

export function validateAdhanSettings(
  settings: AdhanSettings,
): ValidationResult {
  const issues: ValidationIssue[] = [];

  issues.push(...validateGeneral(settings.general));

  if (settings.prayers) {
    for (const prayer of VALID_PRAYERS) {
      const ps = settings.prayers[prayer];
      if (ps) {
        issues.push(...validatePrayerSettings(prayer, ps, `prayers.${prayer}`));
      }
    }
  }

  return {
    valid: issues.every((i) => i.severity !== 'error'),
    issues,
  };
}

// ─── Partial settings validation (for periods) ────────────────────────────────

export function validatePartialAdhanSettings(
  settings: PartialAdhanSettings,
): ValidationResult {
  const issues: ValidationIssue[] = [];

  if (settings.general) {
    // Only validate fields that are actually present
    const g = settings.general;
    if (g.method !== undefined && !VALID_METHODS.has(g.method))
      issues.push(err('general.method', `Unknown method: ${g.method}`));
    if (g.madhab !== undefined && !VALID_MADHAB.has(g.madhab))
      issues.push(err('general.madhab', `Unknown madhab: ${g.madhab}`));
    if (
      g.highLatitudeRule !== undefined &&
      !VALID_HIGH_LAT.has(g.highLatitudeRule)
    )
      issues.push(
        err(
          'general.highLatitudeRule',
          `Unknown highLatitudeRule: ${g.highLatitudeRule}`,
        ),
      );
    if (g.rounding !== undefined && !VALID_ROUNDING.has(g.rounding))
      issues.push(err('general.rounding', `Unknown rounding: ${g.rounding}`));
    if (
      g.polarCircleResolution !== undefined &&
      !VALID_POLAR.has(g.polarCircleResolution)
    )
      issues.push(
        err(
          'general.polarCircleResolution',
          `Unknown polarCircleResolution: ${g.polarCircleResolution}`,
        ),
      );
    if (g.shafaq !== undefined && !VALID_SHAFAQ.has(g.shafaq))
      issues.push(err('general.shafaq', `Unknown shafaq: ${g.shafaq}`));
  }

  if (settings.prayers) {
    for (const prayer of VALID_PRAYERS) {
      const ps = settings.prayers[prayer];
      if (ps) {
        issues.push(...validatePrayerSettings(prayer, ps, `prayers.${prayer}`));
      }
    }
  }

  if (!settings.general && !settings.prayers) {
    issues.push(
      err('settings', 'Period settings must contain at least one field'),
    );
  }

  return {
    valid: issues.every((i) => i.severity !== 'error'),
    issues,
  };
}

// ─── Date-range / period-specific validation ──────────────────────────────────

export function validatePeriodDates(
  startDate: string,
  endDate: string,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate))
    issues.push(err('startDate', 'startDate must be YYYY-MM-DD'));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate))
    issues.push(err('endDate', 'endDate must be YYYY-MM-DD'));

  if (issues.length === 0 && startDate > endDate)
    issues.push(err('endDate', 'endDate must be on or after startDate'));

  if (issues.length === 0) {
    const start = new Date(startDate);
    const end = new Date(endDate);
    const diffDays = (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24);
    if (diffDays > 366)
      issues.push(warn('endDate', 'Period is longer than one year'));
  }

  return issues;
}

/**
 * Validate bound pairs after base-version and active-period merging. This catches
 * conflicts split across configuration layers (for example, a period floor that
 * exceeds a base-version cap).
 */
export function validateResolvedPrayerBounds(
  perPrayer: Record<
    PrayerKey,
    Pick<ResolvedPrayerParams, 'notBefore' | 'notAfter'>
  >,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const prayer of VALID_PRAYERS) {
    const params = perPrayer[prayer];
    const { notBefore, notAfter } = params;
    if (
      notBefore != null &&
      notAfter != null &&
      /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(notBefore) &&
      /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(notAfter) &&
      notBefore > notAfter
    ) {
      issues.push(
        err(
          `prayers.${prayer}`,
          'Resolved notBefore must be on or before notAfter',
        ),
      );
    }
  }
  return issues;
}

/**
 * Check strict prayer order over 365 consecutive local-calendar dates.
 * The callback must return the adapter's final (offset + bound-clamped) times.
 * Keeping calculation outside this module makes the rule validator pure and
 * allows the service to use the same resolver/adapter path as production.
 */
export type SweepPrayerTime = { valueOf(): number };
export type SweepPrayerTimes = Pick<
  Record<PrayerKey, SweepPrayerTime>,
  'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha'
>;

export function validateYearSweep(
  startDate: string,
  getPrayerTimes: (date: string) => SweepPrayerTimes,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
    return [err('yearSweep.startDate', 'startDate must be YYYY-MM-DD')];
  }

  const cursor = new Date(`${startDate}T00:00:00.000Z`);
  if (
    Number.isNaN(cursor.getTime()) ||
    cursor.toISOString().slice(0, 10) !== startDate
  ) {
    return [
      err('yearSweep.startDate', 'startDate must be a valid calendar date'),
    ];
  }

  const order: PrayerKey[] = [
    'fajr',
    'sunrise',
    'dhuhr',
    'asr',
    'maghrib',
    'isha',
  ];
  for (let offset = 0; offset < 365; offset++) {
    const date = new Date(cursor);
    date.setUTCDate(cursor.getUTCDate() + offset);
    const dateString = date.toISOString().slice(0, 10);
    try {
      const times = getPrayerTimes(dateString);
      for (let index = 0; index < order.length - 1; index++) {
        const earlier = order[index];
        const later = order[index + 1];
        if (!(times[earlier].valueOf() < times[later].valueOf())) {
          issues.push(
            err(
              `yearSweep.${dateString}`,
              `Prayer order violated: ${earlier} must be before ${later}`,
            ),
          );
          break;
        }
      }
    } catch (error) {
      issues.push(
        err(
          `yearSweep.${dateString}`,
          `Unable to calculate prayer times: ${error instanceof Error ? error.message : String(error)}`,
        ),
      );
      break;
    }
  }
  return issues;
}
