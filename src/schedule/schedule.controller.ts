import {
  Controller,
  Get,
  Query,
  BadRequestException,
  NotFoundException,
  UseGuards,
  Req,
  Optional,
} from '@nestjs/common';
import type { Request } from 'express';
import { PartnerApiKeyGuard } from '../auth/partner-api-key.guard';
import { AuthService } from '../auth/auth.service';
import { parseCookie } from '../auth/auth.crypto';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { PartnerScopes } from '../auth/partner-scopes.decorator';
import { ScheduleService } from './schedule.service';
import { ScheduleQueryDto } from './dto/schedule-query.dto';
import { DailySchedule } from './daily-schedule.interface';
import dayjs from '../dayjs';
import { PrismaService } from '../prisma/prisma.service';

/** Maximum allowed date range for range queries (inclusive). */
const MAX_RANGE_DAYS = 366;

@Controller('api/v1/schedule')
export class ScheduleController {
  constructor(
    private readonly scheduleService: ScheduleService,
    private readonly prisma: PrismaService,
    @Optional() private readonly authService?: AuthService,
  ) {}

  private async resolvePublicMasjidId(
    slug?: string,
    req?: Request,
  ): Promise<number | undefined> {
    const masjid = slug
      ? await this.prisma.masjid.findUnique({ where: { slug } })
      : await this.prisma.masjid.findUnique({ where: { id: 1 } });
    if (!masjid || !masjid.isActive || masjid.status === 'SUSPENDED') {
      throw new NotFoundException('Schedule not found');
    }
    if (masjid.status === 'PENDING_APPROVAL') {
      const token = parseCookie(req?.headers?.cookie, 'iqama_session');
      const session =
        token && this.authService
          ? await this.authService.authenticateSession(token)
          : null;
      const canPreview =
        session &&
        (session.role === 'PLATFORM_ADMIN' || session.masjidId === masjid.id);
      if (!canPreview) {
        throw new NotFoundException('Schedule not found');
      }
    } else if (masjid.status !== 'ACTIVE') {
      throw new NotFoundException('Schedule not found');
    }
    return slug ? masjid.id : undefined;
  }

  @Get()
  async getSchedule(
    @Query() query: ScheduleQueryDto,
    @Req() req?: Request,
  ): Promise<DailySchedule | DailySchedule[]> {
    const masjidId = await this.resolvePublicMasjidId(query.masjid, req);
    const { date, start_date, end_date } = query;

    // Mutual exclusion: date + (start_date or end_date)
    if (date && (start_date || end_date)) {
      throw new BadRequestException(
        "Cannot use 'date' together with 'start_date' or 'end_date'",
      );
    }

    // Only one of start_date/end_date provided
    if ((start_date && !end_date) || (!start_date && end_date)) {
      throw new BadRequestException(
        "'start_date' and 'end_date' must be provided together",
      );
    }

    // Neither date nor start_date+end_date
    if (!date && !start_date && !end_date) {
      throw new BadRequestException(
        "Provide either 'date' or both 'start_date' and 'end_date'",
      );
    }

    // start_date > end_date
    if (start_date && end_date && start_date > end_date) {
      throw new BadRequestException(
        "'start_date' must not be after 'end_date'",
      );
    }

    // Cap range to prevent unbounded schedule generation
    if (start_date && end_date) {
      const rangeDays = dayjs(end_date).diff(dayjs(start_date), 'day') + 1;
      if (rangeDays > MAX_RANGE_DAYS) {
        throw new BadRequestException(
          `Date range must not exceed ${MAX_RANGE_DAYS} days (requested ${rangeDays})`,
        );
      }
    }

    if (date) {
      return masjidId !== undefined
        ? this.scheduleService.getScheduleForDate(date, masjidId)
        : this.scheduleService.getScheduleForDate(date);
    }

    return masjidId !== undefined
      ? this.scheduleService.getScheduleForRange(
          start_date!,
          end_date!,
          masjidId,
        )
      : this.scheduleService.getScheduleForRange(start_date!, end_date!);
  }

  /** Partner API: tenant is resolved exclusively from the supplied masjid API key. */
  @Get('partner')
  @PartnerScopes('schedule:read')
  @UseGuards(PartnerApiKeyGuard)
  async getPartnerSchedule(
    @Query() query: ScheduleQueryDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<DailySchedule | DailySchedule[]> {
    const masjidId = req.principal?.masjidId;
    if (!masjidId)
      throw new BadRequestException('API key has no masjid context');
    const { date, start_date, end_date } = query;
    if (date && (start_date || end_date))
      throw new BadRequestException(
        "Cannot use 'date' together with 'start_date' or 'end_date'",
      );
    if ((start_date && !end_date) || (!start_date && end_date))
      throw new BadRequestException(
        "'start_date' and 'end_date' must be provided together",
      );
    if (!date && !start_date && !end_date)
      throw new BadRequestException(
        "Provide either 'date' or both 'start_date' and 'end_date'",
      );
    if (start_date && end_date && start_date > end_date)
      throw new BadRequestException(
        "'start_date' must not be after 'end_date'",
      );
    if (start_date && end_date) {
      const rangeDays = dayjs(end_date).diff(dayjs(start_date), 'day') + 1;
      if (rangeDays > MAX_RANGE_DAYS)
        throw new BadRequestException(
          `Date range must not exceed ${MAX_RANGE_DAYS} days (requested ${rangeDays})`,
        );
    }
    if (date) return this.scheduleService.getScheduleForDate(date, masjidId);
    return this.scheduleService.getScheduleForRange(
      start_date!,
      end_date!,
      masjidId,
    );
  }
}
