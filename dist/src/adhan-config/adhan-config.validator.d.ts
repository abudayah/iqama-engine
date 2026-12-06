import type { AdhanSettings, PartialAdhanSettings, PrayerKey, ResolvedPrayerParams } from './adhan-config.types';
export interface ValidationIssue {
    field: string;
    message: string;
    severity: 'error' | 'warning';
}
export interface ValidationResult {
    valid: boolean;
    issues: ValidationIssue[];
}
export declare function validateAdhanSettings(settings: AdhanSettings): ValidationResult;
export declare function validatePartialAdhanSettings(settings: PartialAdhanSettings): ValidationResult;
export declare function validatePeriodDates(startDate: string, endDate: string): ValidationIssue[];
export declare function validateResolvedPrayerBounds(perPrayer: Record<PrayerKey, Pick<ResolvedPrayerParams, 'notBefore' | 'notAfter'>>): ValidationIssue[];
export type SweepPrayerTime = {
    valueOf(): number;
};
export type SweepPrayerTimes = Pick<Record<PrayerKey, SweepPrayerTime>, 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha'>;
export declare function validateYearSweep(startDate: string, getPrayerTimes: (date: string) => SweepPrayerTimes): ValidationIssue[];
