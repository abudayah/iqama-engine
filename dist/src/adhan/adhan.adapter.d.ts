import { ConfigService } from '@nestjs/config';
import { Dayjs } from 'dayjs';
import type { ResolvedAdhanSettings, PrayerKey } from '../adhan-config/adhan-config.types';
export interface RawPrayerTimes {
    fajr: Dayjs;
    sunrise: Dayjs;
    dhuhr: Dayjs;
    asr: Dayjs;
    asrHanafi: Dayjs;
    maghrib: Dayjs;
    isha: Dayjs;
    azanClamped: Partial<Record<PrayerKey, boolean>>;
}
export interface AdhanLocationOverrides {
    latitude?: number;
    longitude?: number;
    timezone?: string;
}
export declare class AdhanAdapter {
    private readonly configService;
    private readonly latitude;
    private readonly longitude;
    private readonly timezone;
    constructor(configService: ConfigService);
    getPrayerTimes(date: Date, overrides?: AdhanLocationOverrides): RawPrayerTimes;
    getPrayerTimesFromConfig(date: Date, resolved: ResolvedAdhanSettings, overrides?: AdhanLocationOverrides): RawPrayerTimes;
    private resolveLocation;
    private clampTime;
    private _toRaw;
}
