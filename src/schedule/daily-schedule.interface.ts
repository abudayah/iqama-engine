export interface PrayerEntry {
  azan: string; // HH:mm
  iqama: string; // HH:mm
  /** True when a non-zero per-prayer Azan offset is applied (base or active period). */
  azan_customized?: boolean;
  /** True when the guardrail raised/lowered the Iqama (min gap after Azan, or Fajr 60 min before sunrise). */
  iqama_clamped?: boolean;
  /**
   * Fajr only: Azan + 3 min made it impossible to end 60 min before sunrise.
   * The gap wins; this flags the day so it is never silent.
   */
  iqama_conflict?: boolean;
}

export interface DailySchedule {
  date: string; // YYYY-MM-DD
  timezone?: string; // IANA timezone for the masjid, e.g. "America/Vancouver"
  hijri_date: string; // e.g., "Dhul Hijjah 25, 1446"
  hijri_day?: number; // 1–30
  hijri_month?: number; // 1–12
  day_of_week: string; // e.g. "Friday"
  is_dst: boolean;
  /** Day-level flag: true when any prayer on this day has `iqama_conflict` (today only Fajr). */
  iqama_conflict?: boolean;
  fajr: PrayerEntry;
  sunrise: string; // HH:mm
  dhuhr: PrayerEntry;
  asr: PrayerEntry;
  /** Hanafi Asr Azan time (`HH:mm`); `asr.azan` remains majority/Shafi'i. */
  asr_hanafi: string;
  maghrib: PrayerEntry;
  isha: PrayerEntry;
  /** Eid prayer times injected when the date is an Eid day */
  eid_prayer_1?: string; // HH:mm — 1st Eid prayer
  eid_prayer_2?: string; // HH:mm — 2nd Eid prayer
  qiyam_time?: string; // HH:mm
  metadata: {
    calculation_method: string; // e.g. 'NorthAmerica' (ISNA), 'MuslimWorldLeague', etc.
    has_overrides: boolean;
  };
}
