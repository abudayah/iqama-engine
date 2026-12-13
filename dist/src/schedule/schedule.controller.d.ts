import type { Request } from 'express';
import { AuthService } from '../auth/auth.service';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { ScheduleService } from './schedule.service';
import { ScheduleQueryDto } from './dto/schedule-query.dto';
import { DailySchedule } from './daily-schedule.interface';
import { PrismaService } from '../prisma/prisma.service';
export declare class ScheduleController {
    private readonly scheduleService;
    private readonly prisma;
    private readonly authService?;
    constructor(scheduleService: ScheduleService, prisma: PrismaService, authService?: AuthService | undefined);
    private resolvePublicMasjidId;
    getSchedule(query: ScheduleQueryDto, req?: Request): Promise<DailySchedule | DailySchedule[]>;
    getPartnerSchedule(query: ScheduleQueryDto, req: AuthenticatedRequest): Promise<DailySchedule | DailySchedule[]>;
}
