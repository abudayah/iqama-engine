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
import { CreatePeriodDto, CreateVersionDto, PreviewDto, UpdatePeriodDto } from '../adhan-config/dto';
import { SubmitOverrideDto } from '../hijri-calendar/dto/submit-override.dto';
declare class MasjidLocationDto {
    latitude?: number;
    longitude?: number;
    timezone?: string;
    name?: string;
    address?: string;
    themeColor?: string;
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
        themeColor: string | null;
        status: string;
        logoUrl: string | null;
        logoMimeType: string | null;
        logoUpdatedAt: Date | null;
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
        themeColor: string | null;
        status: string;
        logoUrl: string | null;
        logoMimeType: string | null;
        logoUpdatedAt: Date | null;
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
    getIqamaCatalog(): {
        readonly prayers: {
            name: import("../iqama-rules/iqama-rules.types").PrayerName;
            weeklyLockAllowed: boolean;
            fridayStartRequired: boolean;
            sunriseLimitAllowed: boolean;
        }[];
        readonly baseTypes: readonly [{
            readonly type: 'OFFSET';
            readonly label: 'Minutes after Azan';
            readonly fields: readonly [{
                name: string;
                label: string;
                kind: 'int';
                required: boolean;
                min: number;
                max: number;
                integer: boolean;
            }];
        }, {
            readonly type: 'FIXED_TIME';
            readonly label: 'Fixed clock time';
            readonly fields: readonly [{
                name: string;
                label: string;
                kind: 'time';
                required: boolean;
                format: string;
            }];
        }, {
            readonly type: 'SCALED_GAP';
            readonly label: 'Gap that scales with Azan time';
            readonly note: 'Azan times must be strictly increasing; the gap is held flat before the first and after the last point.';
            readonly fields: readonly [{
                readonly name: 'points';
                readonly label: 'Points';
                readonly kind: 'list';
                readonly required: true;
                readonly minItems: 2;
                readonly maxItems: 10;
                readonly item: readonly [{
                    name: string;
                    label: string;
                    kind: 'time';
                    required: boolean;
                    format: string;
                }, {
                    name: string;
                    label: string;
                    kind: 'int';
                    required: boolean;
                    min: number;
                    max: number;
                    integer: boolean;
                }];
            }];
        }, {
            readonly type: 'SEASONAL';
            readonly label: 'Seasonal fixed times';
            readonly note: 'Repeats every year; the last segment wraps over New Year. Start dates must be unique.';
            readonly fields: readonly [{
                readonly name: 'segments';
                readonly label: 'Segments';
                readonly kind: 'list';
                readonly required: true;
                readonly minItems: 1;
                readonly maxItems: 24;
                readonly item: readonly [{
                    readonly name: 'start';
                    readonly label: 'Starts on';
                    readonly kind: 'object';
                    readonly required: true;
                    readonly discriminator: 'kind';
                    readonly variants: readonly [{
                        readonly value: 'DATE';
                        readonly label: 'A calendar date';
                        readonly fields: readonly [{
                            name: string;
                            label: string;
                            kind: 'int';
                            required: boolean;
                            min: number;
                            max: number;
                            integer: boolean;
                        }, {
                            name: string;
                            label: string;
                            kind: 'int';
                            required: boolean;
                            min: number;
                            max: number;
                            integer: boolean;
                        }];
                    }, {
                        readonly value: 'FIRST_FRIDAY';
                        readonly label: 'The first Friday of a month';
                        readonly fields: readonly [{
                            name: string;
                            label: string;
                            kind: 'int';
                            required: boolean;
                            min: number;
                            max: number;
                            integer: boolean;
                        }];
                    }];
                }, {
                    name: string;
                    label: string;
                    kind: 'time';
                    required: boolean;
                    format: string;
                }];
            }];
        }];
        readonly modifiers: readonly [{
            readonly name: 'limits';
            readonly label: 'Limits';
            readonly kind: 'object';
            readonly required: false;
            readonly fields: readonly [{
                readonly name: string;
                readonly label: string;
                readonly kind: 'int';
                readonly min: number;
                readonly max: number;
                readonly integer: boolean;
                readonly required: false;
            }, {
                readonly name: string;
                readonly label: string;
                readonly kind: 'int';
                readonly min: number;
                readonly max: number;
                readonly integer: boolean;
                readonly required: false;
                readonly prayers: readonly ['fajr'];
            }];
        }, {
            readonly name: 'rounding';
            readonly label: 'Rounding';
            readonly kind: 'object';
            readonly required: false;
            readonly fields: readonly [{
                readonly name: 'mode';
                readonly label: 'Direction';
                readonly kind: 'enum';
                readonly required: true;
                readonly options: readonly [{
                    readonly value: 'CEIL';
                    readonly label: 'Round up';
                }, {
                    readonly value: 'FLOOR';
                    readonly label: 'Round down';
                }, {
                    readonly value: 'NEAREST';
                    readonly label: 'Round to nearest';
                }];
            }, {
                readonly name: 'step';
                readonly label: 'To a multiple of (minutes)';
                readonly kind: 'enum';
                readonly required: true;
                readonly options: {
                    value: 5 | 10 | 15 | 30 | 60;
                    label: string;
                }[];
                readonly default: 5;
            }];
        }, {
            readonly name: 'weekdayAdjust';
            readonly label: 'Weekday adjustment';
            readonly kind: 'object';
            readonly required: false;
            readonly note: 'Minutes added on that weekday, e.g. FRI -5. Leave a weekday empty for no change.';
            readonly fields: {
                name: string;
                label: string;
                kind: 'int';
                min: number;
                max: number;
                integer: boolean;
                required: boolean;
            }[];
        }, {
            readonly name: 'weeklyLock';
            readonly label: 'Hold for the Friday to Thursday week';
            readonly kind: 'bool';
            readonly required: false;
            readonly default: false;
            readonly prayers: readonly import("../iqama-rules/iqama-rules.types").PrayerName[];
        }];
        readonly pipeline: readonly ['base', 'limits', 'rounding', 'weekdayAdjust', 'weeklyLock', 'override', 'guardrails'];
        readonly guardrails: {
            readonly minGapAfterAzanMinutes: 3;
            readonly fajrEndsBeforeSunriseMinutes: 60;
            readonly iqamaStepMinutes: 5;
            readonly fajrSunriseConflictPolicy: 'gap-wins-with-acknowledgement';
        };
    };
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
    getAdminSchedule(date: string | undefined, req: AuthenticatedRequest, id?: string): Promise<import("../schedule/daily-schedule.interface").DailySchedule>;
    getHijriStatus(req: AuthenticatedRequest, id?: string): Promise<import("../hijri-calendar/dto/hijri-calendar-status.dto").HijriCalendarStatusDto>;
    submitHijriOverride(dto: SubmitOverrideDto, req: AuthenticatedRequest, id?: string): Promise<{
        saved: boolean;
    }>;
    deleteHijriOverride(req: AuthenticatedRequest, id?: string): Promise<void>;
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
    getAdhanCatalog(): {
        methods: import("../adhan-config/adhan-catalog").MethodCatalogEntry[];
        madhabValues: import("../adhan-config/adhan-catalog").MadhabName[];
        highLatitudeRuleValues: import("../adhan-config/adhan-catalog").HighLatitudeRuleName[];
        roundingValues: import("../adhan-config/adhan-catalog").RoundingName[];
        shafaqValues: import("../adhan-config/adhan-catalog").ShafaqName[];
        polarCircleResolutionValues: import("../adhan-config/adhan-catalog").PolarCircleResolutionName[];
        recommendedHighLatitudeRule: import("../adhan-config/adhan-catalog").HighLatitudeRuleName;
    };
    previewAdhan(dto: PreviewDto): Promise<{
        previewId: string;
        currentRevision: number;
        warnings: import("../adhan-config/adhan-config.validator").ValidationIssue[];
    }>;
    createAdhanVersion(dto: CreateVersionDto, req: AuthenticatedRequest): Promise<{
        id: number;
        effectiveFrom: string;
        settings: string;
        createdBy: string;
        createdAt: Date;
    }>;
    createAdhanPeriod(dto: CreatePeriodDto, req: AuthenticatedRequest): Promise<{
        id: number;
        label: string;
        startDate: string;
        endDate: string;
        settings: string;
        createdBy: string;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
    }>;
    updateAdhanPeriod(id: number, dto: UpdatePeriodDto): Promise<{
        id: number;
        label: string;
        startDate: string;
        endDate: string;
        settings: string;
        createdBy: string;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: Date | null;
    }>;
    deleteAdhanPeriod(id: number, previewId: string): Promise<void>;
}
export {};
