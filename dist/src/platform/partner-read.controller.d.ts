import type { AuthenticatedRequest } from '../auth/auth.types';
import { CalendarOverrideService } from '../hijri-calendar/calendar-override.service';
import { QiyamConfigService } from '../hijri-calendar/qiyam-config.service';
import { AdhanConfigService } from '../adhan-config/adhan-config.service';
import { PrismaService } from '../prisma/prisma.service';
export declare class PartnerReadController {
    private readonly prisma;
    private readonly calendar;
    private readonly qiyam;
    private readonly adhan;
    constructor(prisma: PrismaService, calendar: CalendarOverrideService, qiyam: QiyamConfigService, adhan: AdhanConfigService);
    private requireMasjid;
    getAdhan(): Promise<{
        currentRevision: number;
        versions: import("../adhan-config/adhan-config.types").AdhanConfigVersionRecord[];
        periods: import("../adhan-config/adhan-config.types").AdhanConfigPeriodRecord[];
        effective: import("../adhan-config/adhan-config.types").ResolvedAdhanSettings | null;
        recommendedHighLatitudeRule: import("../adhan-config/adhan-catalog").HighLatitudeRuleName;
        today: string;
        timezone: string;
        latitude: number;
        longitude: number;
    }>;
    getHijri(req: AuthenticatedRequest): Promise<import("../hijri-calendar/dto/hijri-calendar-status.dto").HijriCalendarStatusDto>;
    getEid(req: AuthenticatedRequest, date?: string): Promise<import("../hijri-calendar/dto/eid-prayer-record.dto").EidPrayerRecordDto[]>;
    getQiyam(req: AuthenticatedRequest): Promise<{
        hijri_year: number;
        start_time: string;
    } | null>;
}
