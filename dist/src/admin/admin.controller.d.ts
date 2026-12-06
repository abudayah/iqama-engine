import { PrismaService } from '../prisma/prisma.service';
import { ScheduleBuilderService } from '../schedule-builder/schedule-builder.service';
import { CreateOverrideDto } from './dto/create-override.dto';
import { UpdateOverrideDto } from './dto/update-override.dto';
import { OverrideService } from '../override/override.service';
export declare class AdminController {
    private readonly prisma;
    private readonly scheduleBuilder;
    private readonly overrideService;
    constructor(prisma: PrismaService, scheduleBuilder: ScheduleBuilderService, overrideService: OverrideService);
    createOverride(dto: CreateOverrideDto): Promise<{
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
    listOverrides(): Promise<{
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
    getOverride(id: number): Promise<{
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
    updateOverride(id: number, dto: UpdateOverrideDto): Promise<{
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
    deleteOverride(id: number): Promise<void>;
    clearCache(): Promise<void>;
    clearAllOverrides(): Promise<void>;
}
