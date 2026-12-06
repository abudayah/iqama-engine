import {
  validateAdhanSettings,
  validatePartialAdhanSettings,
  validatePeriodDates,
  validateYearSweep,
  validateResolvedPrayerBounds,
} from './adhan-config.validator';
import type { AdhanSettings, PartialAdhanSettings } from './adhan-config.types';

const VALID_BASE: AdhanSettings = {
  general: {
    method: 'NorthAmerica',
    madhab: 'shafi',
    highLatitudeRule: 'TwilightAngle',
    polarCircleResolution: 'Unresolved',
    rounding: 'Nearest',
  },
  prayers: {},
};

describe('validateAdhanSettings', () => {
  it('accepts valid base settings', () => {
    const result = validateAdhanSettings(VALID_BASE);
    expect(result.valid).toBe(true);
    expect(result.issues).toHaveLength(0);
  });

  it('rejects an unknown method', () => {
    const settings: AdhanSettings = {
      ...VALID_BASE,
      general: { ...VALID_BASE.general, method: 'Bogus' as never },
    };
    const result = validateAdhanSettings(settings);
    expect(result.valid).toBe(false);
    expect(result.issues.some((i) => i.field === 'general.method')).toBe(true);
  });

  it('rejects an unknown madhab', () => {
    const settings: AdhanSettings = {
      ...VALID_BASE,
      general: { ...VALID_BASE.general, madhab: 'maliki' as never },
    };
    const result = validateAdhanSettings(settings);
    expect(result.valid).toBe(false);
  });

  it('rejects shafaq when method is not MoonsightingCommittee', () => {
    const settings: AdhanSettings = {
      ...VALID_BASE,
      general: { ...VALID_BASE.general, shafaq: 'Ahmer' },
    };
    const result = validateAdhanSettings(settings);
    expect(result.valid).toBe(false);
    expect(result.issues.some((i) => i.field === 'general.shafaq')).toBe(true);
  });

  it('allows shafaq when method is MoonsightingCommittee', () => {
    const settings: AdhanSettings = {
      ...VALID_BASE,
      general: {
        ...VALID_BASE.general,
        method: 'MoonsightingCommittee',
        shafaq: 'General',
      },
    };
    const result = validateAdhanSettings(settings);
    expect(result.valid).toBe(true);
  });

  it('rejects fajrAngle out of range', () => {
    const settings: AdhanSettings = {
      ...VALID_BASE,
      prayers: { fajr: { fajrAngle: 5 } },
    };
    const result = validateAdhanSettings(settings);
    expect(result.valid).toBe(false);
  });

  it('rejects ishaAngle and ishaInterval together', () => {
    const settings: AdhanSettings = {
      ...VALID_BASE,
      prayers: { isha: { ishaAngle: 15, ishaInterval: 90 } },
    };
    const result = validateAdhanSettings(settings);
    expect(result.valid).toBe(false);
  });

  it('rejects offsetMinutes above hard limit', () => {
    const settings: AdhanSettings = {
      ...VALID_BASE,
      prayers: { fajr: { offsetMinutes: 90 } },
    };
    const result = validateAdhanSettings(settings);
    expect(result.valid).toBe(false);
  });

  it('warns when offsetMinutes exceeds soft limit', () => {
    const settings: AdhanSettings = {
      ...VALID_BASE,
      prayers: { fajr: { offsetMinutes: 15 } },
    };
    const result = validateAdhanSettings(settings);
    expect(result.valid).toBe(true); // only a warning, not an error
    expect(result.issues.some((i) => i.severity === 'warning')).toBe(true);
  });

  it.each(['3:15', '24:00', '12:60', 'not-a-time'])(
    'rejects invalid notBefore value %s',
    (notBefore) => {
      const result = validateAdhanSettings({
        ...VALID_BASE,
        prayers: { fajr: { notBefore } },
      });
      expect(result.valid).toBe(false);
      expect(
        result.issues.some((issue) => issue.field === 'prayers.fajr.notBefore'),
      ).toBe(true);
    },
  );

  it('accepts null bounds and valid HH:mm bounds', () => {
    const result = validateAdhanSettings({
      ...VALID_BASE,
      prayers: { fajr: { notBefore: '03:15' }, isha: { notAfter: null } },
    });
    expect(result.valid).toBe(true);
  });

  it('rejects notBefore later than notAfter', () => {
    const result = validateAdhanSettings({
      ...VALID_BASE,
      prayers: { fajr: { notBefore: '05:00', notAfter: '04:59' } },
    });
    expect(result.valid).toBe(false);
    expect(
      result.issues.some((issue) => issue.message.includes('notBefore')),
    ).toBe(true);
  });

  it('accepts a valid offset within soft limit', () => {
    const settings: AdhanSettings = {
      ...VALID_BASE,
      prayers: { maghrib: { offsetMinutes: 5 } },
    };
    const result = validateAdhanSettings(settings);
    expect(result.valid).toBe(true);
    expect(result.issues).toHaveLength(0);
  });
});

describe('validatePartialAdhanSettings', () => {
  it('accepts a valid partial settings', () => {
    const settings: PartialAdhanSettings = {
      prayers: { isha: { offsetMinutes: -6 } },
    };
    const result = validatePartialAdhanSettings(settings);
    expect(result.valid).toBe(true);
  });

  it('rejects empty settings (no general, no prayers)', () => {
    const result = validatePartialAdhanSettings({});
    expect(result.valid).toBe(false);
  });

  it('rejects an invalid method in partial general', () => {
    const settings: PartialAdhanSettings = {
      general: { method: 'Fake' as never },
    };
    const result = validatePartialAdhanSettings(settings);
    expect(result.valid).toBe(false);
  });
});

describe('validatePeriodDates', () => {
  it('accepts a valid date range', () => {
    const issues = validatePeriodDates('2025-03-01', '2025-03-31');
    expect(issues.filter((i) => i.severity === 'error')).toHaveLength(0);
  });

  it('accepts a single-day range', () => {
    const issues = validatePeriodDates('2025-06-15', '2025-06-15');
    expect(issues.filter((i) => i.severity === 'error')).toHaveLength(0);
  });

  it('rejects endDate before startDate', () => {
    const issues = validatePeriodDates('2025-06-15', '2025-06-01');
    expect(issues.some((i) => i.severity === 'error')).toBe(true);
  });

  it('rejects invalid date format', () => {
    const issues = validatePeriodDates('15/06/2025', '2025-06-30');
    expect(issues.some((i) => i.severity === 'error')).toBe(true);
  });

  it('warns for a range over one year', () => {
    const issues = validatePeriodDates('2025-01-01', '2026-06-01');
    expect(issues.some((i) => i.severity === 'warning')).toBe(true);
  });
});

describe('validateResolvedPrayerBounds', () => {
  it('rejects a bound conflict after base and period settings are merged', () => {
    const empty = { notBefore: null, notAfter: null };
    const issues = validateResolvedPrayerBounds({
      fajr: { ...empty, notBefore: '05:00', notAfter: '04:59' },
      sunrise: empty,
      dhuhr: empty,
      asr: empty,
      maghrib: empty,
      isha: empty,
    });
    expect(issues).toHaveLength(1);
    expect(issues[0].field).toBe('prayers.fajr');
  });
});

describe('validateYearSweep', () => {
  const ordered = (day: number) => ({
    fajr: { valueOf: () => day + 1 },
    sunrise: { valueOf: () => day + 2 },
    dhuhr: { valueOf: () => day + 3 },
    asr: { valueOf: () => day + 4 },
    maghrib: { valueOf: () => day + 5 },
    isha: { valueOf: () => day + 6 },
  });

  it('checks all 365 dates in the sweep', () => {
    const visited: string[] = [];
    const issues = validateYearSweep('2027-01-01', (date) => {
      visited.push(date);
      return ordered(visited.length * 10);
    });
    expect(issues).toHaveLength(0);
    expect(visited).toHaveLength(365);
    expect(visited[0]).toBe('2027-01-01');
    expect(visited[364]).toBe('2027-12-31');
  });

  it('rejects an order violation after bounds are applied', () => {
    const issues = validateYearSweep('2027-01-01', (date) => ({
      ...ordered(0),
      fajr: { valueOf: () => (date === '2027-01-03' ? 20 : 1) },
    }));
    expect(issues.some((issue) => issue.field === 'yearSweep.2027-01-03')).toBe(
      true,
    );
  });
});
