import type { AuthenticatedRequest } from '../auth/auth.types';
import { ScheduleService } from './schedule.service';
import { ScheduleQueryDto } from './dto/schedule-query.dto';
import { DailySchedule } from './daily-schedule.interface';
import { PrismaService } from '../prisma/prisma.service';
export declare class ScheduleController {
    private readonly scheduleService;
    private readonly prisma;
    constructor(scheduleService: ScheduleService, prisma: PrismaService);
    private assertPublicMasjidActive;
    getSchedule(query: ScheduleQueryDto): Promise<DailySchedule | DailySchedule[]>;
    getPartnerSchedule(query: ScheduleQueryDto, req: AuthenticatedRequest): Promise<DailySchedule | DailySchedule[]>;
}
