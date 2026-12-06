import { PrismaService } from '../prisma/prisma.service';
import { ScheduleBuilderService } from '../schedule-builder/schedule-builder.service';
import { OverrideService } from '../override/override.service';
import { IqamaRulesService } from '../iqama-rules/iqama-rules.service';
import { CalendarOverrideService } from '../hijri-calendar/calendar-override.service';
import { QiyamConfigService } from '../hijri-calendar/qiyam-config.service';
import { AdhanConfigService } from '../adhan-config/adhan-config.service';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { CreateOverrideDto } from '../admin/dto/create-override.dto';
import { UpdateOverrideDto } from '../admin/dto/update-override.dto';
import { PreviewIqamaRulesDto } from '../iqama-rules/dto/preview-iqama-rules.dto';
import { CreateIqamaRulesVersionDto } from '../iqama-rules/dto/create-iqama-rules-version.dto';
declare class MasjidLocationDto {
    latitude?: number;
    longitude?: number;
    timezone?: string;
    name?: string;
    address?: string;
}
export declare class EidSlotDto {
    label: string;
    time: string;
}
export declare class EidPrayerDto {
    type: string;
    hijriYear: number;
    date: string;
    prayers: EidSlotDto[];
}
declare class QiyamDto {
    hijriYear: number;
    start_time: string;
}
export declare class PartnerAdminController {
    private readonly prisma;
    private readonly scheduleBuilder;
    private readonly overrides;
    private readonly iqama;
    private readonly calendar;
    private readonly qiyam;
    private readonly adhan;
    constructor(prisma: PrismaService, scheduleBuilder: ScheduleBuilderService, overrides: OverrideService, iqama: IqamaRulesService, calendar: CalendarOverrideService, qiyam: QiyamConfigService, adhan: AdhanConfigService);
    private tenant;
    private requireMasjid;
    getMasjid(req: AuthenticatedRequest, id?: string): Promise<{
        id: number;
        slug: string;
        name: string;
        address: string | null;
        latitude: number;
        longitude: number;
        timezone: string;
        isActive: boolean;
        createdAt: Date;
        updatedAt: Date;
    }>;
    updateMasjid(dto: MasjidLocationDto, req: AuthenticatedRequest, id?: string): Promise<{
        id: number;
        slug: string;
        name: string;
        address: string | null;
        latitude: number;
        longitude: number;
        timezone: string;
        isActive: boolean;
        createdAt: Date;
        updatedAt: Date;
    }>;
    listOverrides(req: AuthenticatedRequest, id?: string): Promise<{
        id: number;
        masjidId: number;
        prayer: string;
        overrideType: string;
        value: string;
        startDate: Date;
        endDate: Date;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
    }[]>;
    createOverride(dto: CreateOverrideDto, req: AuthenticatedRequest, id?: string): Promise<{
        id: number;
        masjidId: number;
        prayer: string;
        overrideType: string;
        value: string;
        startDate: Date;
        endDate: Date;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
    }>;
    updateOverride(id: number, dto: UpdateOverrideDto, req: AuthenticatedRequest, target?: string): Promise<{
        id: number;
        masjidId: number;
        prayer: string;
        overrideType: string;
        value: string;
        startDate: Date;
        endDate: Date;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
    }>;
    deleteOverride(id: number, req: AuthenticatedRequest, target?: string): Promise<{
        deleted: boolean;
    }>;
    getIqama(req: AuthenticatedRequest, id?: string): Promise<{
        mode: 'db';
        currentRevision: number;
        today: string;
        timezone: string;
        defaultEffectiveFrom: string;
        effective: {
            versionId: number;
            effectiveFrom: string;
            createdAt: Date;
            reason: string | null;
            rules: import("../iqama-rules/iqama-rules.types").RuleSet | null;
            error: string | null;
        } | null;
        latest: {
            versionId: number;
            effectiveFrom: string;
            createdAt: Date;
            reason: string | null;
            rules: import("../iqama-rules/iqama-rules.types").RuleSet | null;
            error: string | null;
        } | null;
        upcoming: {
            versionId: number;
            effectiveFrom: string;
            createdAt: Date;
            reason: string | null;
            rules: import("../iqama-rules/iqama-rules.types").RuleSet | null;
            error: string | null;
        }[];
        versions: {
            id: number;
            effectiveFrom: string;
            createdAt: Date;
            createdBy: string;
            reason: string | null;
            settings: string;
        }[];
    }>;
    previewIqama(dto: PreviewIqamaRulesDto, req: AuthenticatedRequest, id?: string): Promise<{
        previewId: string;
        currentRevision: number;
        effectiveFrom: string;
        requestHash: string;
        warnings: import("../iqama-rules/iqama-rules.types").ValidationIssue[];
        conflicts: {
            date: string;
            prayer: 'fajr';
            azan: string;
            sunrise: string;
            iqama: string;
            brokenLimit: string;
            wonBy: string;
        }[];
        days: {
            date: string;
            day_of_week: string;
            prayers: Record<string, unknown>;
        }[];
        summary: {
            changedDays: number;
            movedNow: number;
            movedProposed: number;
            newlyMoved: number;
            newlyMovedDates: string[];
            noLongerMoved: number;
            from: string;
            to: string;
            totalDays: number;
            daysChanged: number;
            daysClamped: number;
            daysClampedCurrent: number;
            conflictDays: number;
            firstChangedDates: string[];
            firstClampedDates: string[];
            byPrayer: {
                [k: string]: {
                    changedDays: number;
                    movedNow: number;
                    movedProposed: number;
                    newlyMoved: number;
                    newlyMovedDates: string[];
                    noLongerMoved: number;
                    daysChanged: number;
                    daysClamped: number;
                };
            };
        };
    }>;
    saveIqama(dto: CreateIqamaRulesVersionDto, req: AuthenticatedRequest, id?: string): Promise<{
        id: number;
        masjidId: number;
        effectiveFrom: string;
        settings: string;
        reason: string | null;
        createdBy: string;
        createdAt: Date;
    }>;
    getEid(req: AuthenticatedRequest, id?: string): Promise<import("../hijri-calendar/dto/eid-prayer-record.dto").EidPrayerRecordDto[]>;
    saveEid(dto: EidPrayerDto, req: AuthenticatedRequest, id?: string): Promise<{
        saved: boolean;
    }>;
    getQiyam(req: AuthenticatedRequest, id?: string): Promise<{
        hijri_year: number;
        start_time: string;
    } | null>;
    saveQiyam(dto: QiyamDto, req: AuthenticatedRequest, id?: string): Promise<{
        saved: boolean;
    }>;
    getAdhanReadOnly(): Promise<{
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
}
export {};
