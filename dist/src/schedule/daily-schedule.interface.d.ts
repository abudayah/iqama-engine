export interface PrayerEntry {
    azan: string;
    iqama: string;
    azan_customized?: boolean;
    iqama_clamped?: boolean;
    iqama_conflict?: boolean;
}
export interface DailySchedule {
    date: string;
    timezone?: string;
    hijri_date: string;
    hijri_day?: number;
    hijri_month?: number;
    day_of_week: string;
    is_dst: boolean;
    iqama_conflict?: boolean;
    fajr: PrayerEntry;
    sunrise: string;
    dhuhr: PrayerEntry;
    asr: PrayerEntry;
    asr_hanafi: string;
    maghrib: PrayerEntry;
    isha: PrayerEntry;
    eid_prayer_1?: string;
    eid_prayer_2?: string;
    qiyam_time?: string;
    metadata: {
        calculation_method: string;
        has_overrides: boolean;
    };
}
