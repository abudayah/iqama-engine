import { Dayjs } from 'dayjs';
import { PrismaService } from '../prisma/prisma.service';
import { ScheduleBuilderService } from '../schedule-builder/schedule-builder.service';
import { IqamaTimes } from '../iqama-rules/iqama-rules.types';
export interface CreateOverrideInput {
    prayer: string;
    overrideType: string;
    value: string;
    startDate: string;
    endDate: string;
}
export interface UpdateOverrideInput {
    prayer?: string;
    overrideType?: string;
    value?: string;
    startDate?: string;
    endDate?: string;
}
export interface Override {
    id: number;
    masjidId?: number;
    prayer: string;
    overrideType: string;
    value: string;
    startDate: Date;
    endDate: Date;
    createdAt: Date;
    updatedAt: Date;
    deletedAt: Date | null;
}
export declare class OverrideService {
    private readonly prisma;
    private readonly scheduleBuilder?;
    constructor(prisma: PrismaService, scheduleBuilder?: ScheduleBuilderService | undefined);
    listOverrides(masjidId?: number): Promise<Override[]>;
    getOverride(id: number, masjidId?: number): Promise<Override>;
    createOverride(dto: CreateOverrideInput, masjidId?: number): Promise<Override>;
    updateOverride(id: number, dto: UpdateOverrideInput, masjidId?: number): Promise<Override>;
    softDeleteOverride(id: number, masjidId?: number): Promise<Override>;
    getOverridesForRange(startDate: string, endDate: string, masjidId?: number): Promise<Override[]>;
    assertNoOverlap(prayer: string, startDate: string, endDate: string, excludeId?: number, masjidId?: number): Promise<void>;
    findOverlaps(prayer: string, startDate: string, endDate: string, excludeId?: number, masjidId?: number): Promise<Override[]>;
    applyOverrides(rawAzanTimes: Record<string, Dayjs>, rulesIqamaTimes: IqamaTimes, overrides: Override[]): {
        iqamaTimes: IqamaTimes;
        hasOverrides: boolean;
    };
}
