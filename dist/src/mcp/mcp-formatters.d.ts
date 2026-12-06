import type { DailySchedule, PrayerEntry } from '../schedule/daily-schedule.interface';
import { type PrayerName } from '../iqama-rules/iqama-rules.types';
export declare function formatTime12h(hhmm: string): string;
export declare function explainPrayerAdjustment(prayer: PrayerName, entry: PrayerEntry, sunrise?: string): string | undefined;
export interface FormattedPrayerEntry {
    azan: string;
    azan12h: string;
    iqama: string;
    iqama12h: string;
    azanCustomized?: boolean;
    adjustedNote?: string;
}
export interface FormattedScheduleDay {
    date: string;
    dayOfWeek: string;
    hijriDate: string;
    hijriYear?: number;
    hijriMonth?: number;
    hijriDay?: number;
    timezone?: string;
    sunrise: string;
    sunrise12h: string;
    asrHanafi: string;
    asrHanafi12h: string;
    hasOverrides: boolean;
    calculationMethod: string;
    qiyamTime?: string;
    qiyamTime12h?: string;
    eidPrayer1?: string;
    eidPrayer1_12h?: string;
    eidPrayer2?: string;
    eidPrayer2_12h?: string;
    prayers: Record<PrayerName, FormattedPrayerEntry>;
}
export declare function formatScheduleDay(day: DailySchedule): FormattedScheduleDay;
export interface PreviewDayInput {
    date: string;
    day_of_week: string;
    prayers: Record<string, {
        azan: string;
        current: {
            iqama: string;
            clamped: boolean;
        };
        proposed: {
            iqama: string;
            clamped: boolean;
        };
    }>;
}
export declare function formatPreviewDays(days: PreviewDayInput[]): {
    date: string;
    dayOfWeek: string;
    prayers: Record<string, unknown>;
}[];
export declare function formatPreviewConflicts(conflicts: {
    date: string;
    prayer: 'fajr';
    azan: string;
    sunrise: string;
    iqama: string;
}[]): {
    date: string;
    prayer: "fajr";
    azan: string;
    azan12h: string;
    sunrise: string;
    sunrise12h: string;
    iqama: string;
    iqama12h: string;
    explanation: string;
}[];
