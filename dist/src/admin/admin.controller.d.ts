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
    createOverride(dto: CreateOverrideDto): Promise<import("../override/override.service").Override>;
    listOverrides(): Promise<import("../override/override.service").Override[]>;
    getOverride(id: number): Promise<import("../override/override.service").Override>;
    updateOverride(id: number, dto: UpdateOverrideDto): Promise<import("../override/override.service").Override>;
    deleteOverride(id: number): Promise<void>;
    clearCache(): Promise<void>;
    clearAllOverrides(): Promise<void>;
}
