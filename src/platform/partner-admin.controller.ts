import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PrismaService } from '../prisma/prisma.service';
import { ScheduleBuilderService } from '../schedule-builder/schedule-builder.service';
import { OverrideService } from '../override/override.service';
import { IqamaRulesService } from '../iqama-rules/iqama-rules.service';
import { CalendarOverrideService } from '../hijri-calendar/calendar-override.service';
import { QiyamConfigService } from '../hijri-calendar/qiyam-config.service';
import { AdhanConfigService } from '../adhan-config/adhan-config.service';
import { AdminSessionGuard } from '../auth/admin-session.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { PermissionsGuard } from '../auth/permissions.guard';
import { Permissions } from '../auth/permissions.decorator';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { CreateOverrideDto } from '../admin/dto/create-override.dto';
import { UpdateOverrideDto } from '../admin/dto/update-override.dto';
import { PreviewIqamaRulesDto } from '../iqama-rules/dto/preview-iqama-rules.dto';
import { CreateIqamaRulesVersionDto } from '../iqama-rules/dto/create-iqama-rules-version.dto';
import {
  CreatePeriodDto,
  CreateVersionDto,
  PreviewDto,
  UpdatePeriodDto,
} from '../adhan-config/dto';
import { SubmitOverrideDto } from '../hijri-calendar/dto/submit-override.dto';
import { getHijriComponents } from '../hijri-calendar/hijri-utils';
import { normalizeOptionalWebsiteUrl } from '../common/website-url';
import dayjs from '../dayjs';

class MasjidLocationDto {
  @IsOptional() @IsNumber() @Min(-90) @Max(90) latitude?: number;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) longitude?: number;
  @IsOptional() @IsString() timezone?: string;
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(500)
  websiteUrl?: string | null;
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/, {
    message: 'themeColor must be a 6-digit hex color (e.g. #465fff)',
  })
  themeColor?: string;
}

export class EidSlotDto {
  @IsString()
  @MinLength(1)
  label!: string;

  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  time!: string;
}

export class EidPrayerDto {
  @IsIn(['EID_AL_FITR', 'EID_AL_ADHA'])
  type!: string;

  @IsInt()
  hijriYear!: number;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(8)
  @ValidateNested({ each: true })
  @Type(() => EidSlotDto)
  prayers!: EidSlotDto[];
}

class QiyamDto {
  @IsInt()
  hijriYear!: number;

  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  start_time!: string;
}

@Controller('api/v1/partner/admin')
@UseGuards(AdminSessionGuard, RolesGuard, PermissionsGuard)
@Roles('PLATFORM_ADMIN', 'MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR')
export class PartnerAdminController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scheduleBuilder: ScheduleBuilderService,
    private readonly overrides: OverrideService,
    private readonly iqama: IqamaRulesService,
    private readonly calendar: CalendarOverrideService,
    private readonly qiyam: QiyamConfigService,
    private readonly adhan: AdhanConfigService,
  ) {}

  private tenant(req: AuthenticatedRequest, header?: string): number {
    if (
      ['MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR'].includes(
        req.principal?.role ?? '',
      ) &&
      req.principal?.masjidId
    ) {
      if (req.principal.masjidStatus === 'PENDING_APPROVAL') {
        throw new ForbiddenException(
          'Your masjid is pending platform administrator approval',
        );
      }
      return req.principal.masjidId;
    }
    if (
      req.principal?.role === 'PLATFORM_ADMIN' &&
      header &&
      /^\d+$/.test(header) &&
      Number(header) > 0
    ) {
      return Number(header);
    }
    throw new BadRequestException(
      'Platform admins must provide x-masjid-id; partner admins are bound to their own masjid',
    );
  }

  private async requireMasjid(masjidId: number) {
    const masjid = await this.prisma.masjid.findUnique({
      where: { id: masjidId },
    });
    if (!masjid) throw new NotFoundException('Masjid not found');
    return masjid;
  }

  @Get('masjid')
  async getMasjid(
    @Req() req: AuthenticatedRequest,
    @Headers('x-masjid-id') id?: string,
  ) {
    const masjid = await this.requireMasjid(this.tenant(req, id));
    const { logoKey: _logoKey, ...safeMasjid } = masjid;
    return safeMasjid;
  }

  @Permissions('masjid:profile:write')
  @Patch('masjid')
  async updateMasjid(
    @Body() dto: MasjidLocationDto,
    @Req() req: AuthenticatedRequest,
    @Headers('x-masjid-id') id?: string,
  ) {
    const masjidId = this.tenant(req, id);
    await this.requireMasjid(masjidId);
    if (dto.timezone) {
      try {
        new Intl.DateTimeFormat('en-US', { timeZone: dto.timezone }).format();
      } catch {
        throw new BadRequestException('Invalid IANA timezone');
      }
    }
    if (dto.websiteUrl !== undefined) {
      dto.websiteUrl = normalizeOptionalWebsiteUrl(dto.websiteUrl) ?? null;
    }
    const updated = await this.prisma.masjid.update({
      where: { id: masjidId },
      data: dto,
    });
    await this.scheduleBuilder.invalidateCache(undefined, undefined, masjidId);
    await this.prisma.auditLog.create({
      data: {
        actorId: req.principal!.actorId,
        actorRole: req.principal!.role,
        masjidId,
        action: 'MASJID_LOCATION_UPDATED',
        resourceType: 'Masjid',
        resourceId: String(masjidId),
        afterJson: JSON.stringify(dto),
      },
    });
    const { logoKey: _logoKey, ...safeUpdated } = updated;
    return safeUpdated;
  }

  @Permissions('masjid:profile:write')
  @Post('masjid/publish')
  @HttpCode(HttpStatus.OK)
  async publishMasjid(
    @Req() req: AuthenticatedRequest,
    @Headers('x-masjid-id') id?: string,
  ) {
    const masjidId = this.tenant(req, id);
    const masjid = await this.requireMasjid(masjidId);
    if (
      masjid.status === 'PENDING_APPROVAL' &&
      req.principal?.role !== 'PLATFORM_ADMIN'
    ) {
      throw new ForbiddenException(
        'Only a platform administrator can approve and publish a pending masjid',
      );
    }
    if (!masjid.isActive || masjid.status === 'SUSPENDED') {
      throw new ForbiddenException(
        'Suspended or inactive masjids cannot be published',
      );
    }
    const ruleCount = await this.prisma.iqamaRuleVersion.count({
      where: { masjidId },
    });
    if (ruleCount < 1) {
      throw new BadRequestException(
        'Configure and save at least one Iqama Rules version before publishing',
      );
    }
    const updated = await this.prisma.masjid.update({
      where: { id: masjidId },
      data: { status: 'ACTIVE', isActive: true },
    });
    await this.scheduleBuilder.invalidateCache(undefined, undefined, masjidId);
    await this.prisma.auditLog.create({
      data: {
        actorId: req.principal!.actorId,
        actorRole: req.principal!.role,
        masjidId,
        action: 'MASJID_PUBLISHED',
        resourceType: 'Masjid',
        resourceId: String(masjidId),
        beforeJson: JSON.stringify({
          status: masjid.status,
          isActive: masjid.isActive,
        }),
        afterJson: JSON.stringify({
          status: updated.status,
          isActive: updated.isActive,
        }),
      },
    });
    return {
      id: updated.id,
      name: updated.name,
      slug: updated.slug,
      address: updated.address,
      latitude: updated.latitude,
      longitude: updated.longitude,
      timezone: updated.timezone,
      themeColor: updated.themeColor,
      status: updated.status,
      logoUrl: updated.logoUrl,
      logoUpdatedAt: updated.logoUpdatedAt,
    };
  }

  @Get('overrides')
  async listOverrides(
    @Req() req: AuthenticatedRequest,
    @Headers('x-masjid-id') id?: string,
  ) {
    const masjidId = this.tenant(req, id);
    await this.requireMasjid(masjidId);
    return this.overrides.listOverrides(masjidId);
  }

  @Permissions('masjid:overrides:write')
  @Post('overrides')
  async createOverride(
    @Body() dto: CreateOverrideDto,
    @Req() req: AuthenticatedRequest,
    @Headers('x-masjid-id') id?: string,
  ) {
    const masjidId = this.tenant(req, id);
    await this.requireMasjid(masjidId);
    const result = await this.overrides.createOverride(dto, masjidId);
    await this.prisma.auditLog.create({
      data: {
        actorId: req.principal!.actorId,
        actorRole: req.principal!.role,
        masjidId,
        action: 'OVERRIDE_CREATED',
        resourceType: 'Override',
        resourceId: String(result.id),
        afterJson: JSON.stringify({
          prayer: result.prayer,
          value: result.value,
          startDate: result.startDate,
          endDate: result.endDate,
        }),
      },
    });
    return result;
  }

  @Permissions('masjid:overrides:write')
  @Patch('overrides/:id')
  async updateOverride(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateOverrideDto,
    @Req() req: AuthenticatedRequest,
    @Headers('x-masjid-id') target?: string,
  ) {
    const masjidId = this.tenant(req, target);
    const existing = await this.overrides.getOverride(id, masjidId);
    const updated = await this.overrides.updateOverride(id, dto, masjidId);
    await this.prisma.auditLog.create({
      data: {
        actorId: req.principal!.actorId,
        actorRole: req.principal!.role,
        masjidId,
        action: 'OVERRIDE_UPDATED',
        resourceType: 'Override',
        resourceId: String(id),
        beforeJson: JSON.stringify(existing),
        afterJson: JSON.stringify(updated),
      },
    });
    return updated;
  }

  @Permissions('masjid:overrides:write')
  @Post('overrides/:id/delete')
  async deleteOverride(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
    @Headers('x-masjid-id') target?: string,
  ) {
    const masjidId = this.tenant(req, target);
    const existing = await this.overrides.softDeleteOverride(id, masjidId);
    await this.prisma.auditLog.create({
      data: {
        actorId: req.principal!.actorId,
        actorRole: req.principal!.role,
        masjidId,
        action: 'OVERRIDE_DELETED',
        resourceType: 'Override',
        resourceId: String(id),
        beforeJson: JSON.stringify(existing),
      },
    });
    return { deleted: true };
  }

  @Get('iqama-rules')
  async getIqama(
    @Req() req: AuthenticatedRequest,
    @Headers('x-masjid-id') id?: string,
  ) {
    const masjidId = this.tenant(req, id);
    await this.requireMasjid(masjidId);
    return this.iqama.getConfig(masjidId);
  }

  @Get('iqama-rules/catalog')
  getIqamaCatalog() {
    return this.iqama.getCatalog();
  }

  @Permissions('masjid:iqama:write')
  @Post('iqama-rules/preview')
  async previewIqama(
    @Body() dto: PreviewIqamaRulesDto,
    @Req() req: AuthenticatedRequest,
    @Headers('x-masjid-id') id?: string,
  ) {
    const masjidId = this.tenant(req, id);
    await this.requireMasjid(masjidId);
    return this.iqama.preview(dto, masjidId);
  }

  @Permissions('masjid:iqama:write')
  @Put('iqama-rules/base')
  async saveIqama(
    @Body() dto: CreateIqamaRulesVersionDto,
    @Req() req: AuthenticatedRequest,
    @Headers('x-masjid-id') id?: string,
  ) {
    const tenant = this.tenant(req, id);
    await this.requireMasjid(tenant);
    const version = await this.iqama.createVersion(
      dto,
      req.principal!.email,
      tenant,
    );
    await this.prisma.auditLog.create({
      data: {
        actorId: req.principal!.actorId,
        actorRole: req.principal!.role,
        masjidId: tenant,
        action: 'IQAMA_RULE_VERSION_CREATED',
        resourceType: 'IqamaRuleVersion',
        resourceId: String(version.id),
        afterJson: JSON.stringify({
          effectiveFrom: version.effectiveFrom,
          reason: version.reason,
        }),
      },
    });
    return version;
  }

  @Get('eid-prayers')
  async getEid(
    @Req() req: AuthenticatedRequest,
    @Headers('x-masjid-id') id?: string,
  ) {
    const masjidId = this.tenant(req, id);
    const masjid = await this.requireMasjid(masjidId);
    const today = dayjs().tz(masjid.timezone).format('YYYY-MM-DD');
    return this.calendar.getEidPrayers(today, true, masjidId, masjid.timezone);
  }

  @Permissions('masjid:overrides:write')
  @Post('eid-prayers')
  async saveEid(
    @Body() dto: EidPrayerDto,
    @Req() req: AuthenticatedRequest,
    @Headers('x-masjid-id') id?: string,
  ) {
    const masjidId = this.tenant(req, id);
    await this.requireMasjid(masjidId);
    if (
      !Array.isArray(dto.prayers) ||
      dto.prayers.length < 1 ||
      dto.prayers.length > 8 ||
      dto.prayers.some(
        (p) => !p.label || !/^([01]\d|2[0-3]):[0-5]\d$/.test(p.time),
      )
    ) {
      throw new BadRequestException('Invalid Eid prayer slots');
    }
    await this.calendar.upsertSpecialPrayer(
      dto.type,
      dto.hijriYear,
      dto.date,
      dto.prayers,
      masjidId,
    );
    await this.scheduleBuilder.invalidateCache(dto.date, dto.date, masjidId);
    await this.prisma.auditLog.create({
      data: {
        actorId: req.principal!.actorId,
        actorRole: req.principal!.role,
        masjidId,
        action: 'EID_PRAYERS_UPDATED',
        resourceType: 'SpecialPrayer',
        resourceId: `${dto.hijriYear}:${dto.type}`,
        afterJson: JSON.stringify({ date: dto.date, prayers: dto.prayers }),
      },
    });
    return { saved: true };
  }

  @Get('qiyam-config')
  async getQiyam(
    @Req() req: AuthenticatedRequest,
    @Headers('x-masjid-id') id?: string,
  ) {
    const masjidId = this.tenant(req, id);
    const masjid = await this.requireMasjid(masjidId);
    const hijriYear = (await this.calendar.getStatus(masjid.timezone))
      .hijriYear;
    return this.qiyam.getForYear(hijriYear, masjidId);
  }

  @Permissions('masjid:overrides:write')
  @Put('qiyam-config')
  async saveQiyam(
    @Body() dto: QiyamDto,
    @Req() req: AuthenticatedRequest,
    @Headers('x-masjid-id') id?: string,
  ) {
    const masjidId = this.tenant(req, id);
    await this.requireMasjid(masjidId);
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(dto.start_time)) {
      throw new BadRequestException('start_time must be HH:mm');
    }
    await this.qiyam.upsert(dto.hijriYear, dto.start_time, masjidId);
    await this.scheduleBuilder.invalidateCache(undefined, undefined, masjidId);
    await this.prisma.auditLog.create({
      data: {
        actorId: req.principal!.actorId,
        actorRole: req.principal!.role,
        masjidId,
        action: 'QIYAM_UPDATED',
        resourceType: 'QiyamConfig',
        resourceId: String(dto.hijriYear),
        afterJson: JSON.stringify({ start_time: dto.start_time }),
      },
    });
    return { saved: true };
  }

  @Get('schedule')
  async getAdminSchedule(
    @Query('date') date: string | undefined,
    @Req() req: AuthenticatedRequest,
    @Headers('x-masjid-id') id?: string,
  ) {
    const masjidId = this.tenant(req, id);
    const masjid = await this.requireMasjid(masjidId);
    const targetDate =
      date && /^\d{4}-\d{2}-\d{2}$/.test(date)
        ? date
        : dayjs().tz(masjid.timezone).format('YYYY-MM-DD');
    const schedules = await this.scheduleBuilder.getMonth(
      targetDate.slice(0, 7),
      masjidId,
    );
    const match = schedules.find((s) => s.date === targetDate);
    if (!match) throw new NotFoundException(`No schedule for ${targetDate}`);
    return match;
  }

  @Get('hijri-calendar/status')
  async getHijriStatus(
    @Req() req: AuthenticatedRequest,
    @Headers('x-masjid-id') id?: string,
  ) {
    const masjidId = this.tenant(req, id);
    const masjid = await this.requireMasjid(masjidId);
    return this.calendar.getStatus(masjid.timezone);
  }

  @Permissions('platform:governance:write')
  @Post('hijri-calendar/override')
  @HttpCode(HttpStatus.CREATED)
  async submitHijriOverride(
    @Body() dto: SubmitOverrideDto,
    @Req() req: AuthenticatedRequest,
    @Headers('x-masjid-id') id?: string,
  ) {
    const masjidId =
      req.principal?.role === 'PLATFORM_ADMIN' && id && /^\d+$/.test(id)
        ? Number(id)
        : (req.principal?.masjidId ?? 1);
    await this.calendar.submitOverride(dto, masjidId);
    await this.scheduleBuilder.invalidateCache(undefined, undefined, 0);
    await this.prisma.auditLog.create({
      data: {
        actorId: req.principal!.actorId,
        actorRole: req.principal!.role,
        masjidId: null,
        action: 'HIJRI_OVERRIDE_SUBMITTED',
        resourceType: 'CalendarOverride',
        resourceId: `${dto.hijriYear}:${dto.hijriMonth}`,
        afterJson: JSON.stringify({ length: dto.length }),
      },
    });
    return { saved: true };
  }

  @Permissions('platform:governance:write')
  @Delete('hijri-calendar/override')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteHijriOverride(
    @Req() req: AuthenticatedRequest,
    @Headers('x-masjid-id') id?: string,
  ) {
    const masjidId =
      req.principal?.role === 'PLATFORM_ADMIN' && id && /^\d+$/.test(id)
        ? Number(id)
        : (req.principal?.masjidId ?? 1);
    const masjid = await this.prisma.masjid.findUnique({
      where: { id: masjidId },
      select: { timezone: true },
    });
    const tz = masjid?.timezone ?? 'America/Vancouver';
    const { year: hijriYear, month: hijriMonth } = getHijriComponents(
      dayjs().tz(tz),
    );
    await this.calendar.deleteCalendarOverride(hijriYear, hijriMonth);
    await this.scheduleBuilder.invalidateCache(undefined, undefined, 0);
    await this.prisma.auditLog.create({
      data: {
        actorId: req.principal!.actorId,
        actorRole: req.principal!.role,
        masjidId: null,
        action: 'HIJRI_OVERRIDE_DELETED',
        resourceType: 'CalendarOverride',
        resourceId: `${hijriYear}:${hijriMonth}`,
      },
    });
  }

  @Get('adhan-config')
  getAdhanReadOnly() {
    return this.adhan.getConfig();
  }

  @Get('adhan-config/catalog')
  getAdhanCatalog() {
    return this.adhan.getCatalog();
  }

  @Permissions('platform:governance:write')
  @Post('adhan-config/preview')
  @HttpCode(HttpStatus.OK)
  previewAdhan(@Body() dto: PreviewDto) {
    return this.adhan.preview(dto);
  }

  @Permissions('platform:governance:write')
  @Put('adhan-config/base')
  createAdhanVersion(
    @Body() dto: CreateVersionDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.adhan.createVersion(dto, req.principal!.email);
  }

  @Permissions('platform:governance:write')
  @Post('adhan-config/periods')
  @HttpCode(HttpStatus.CREATED)
  createAdhanPeriod(
    @Body() dto: CreatePeriodDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.adhan.createPeriod(dto, req.principal!.email);
  }

  @Permissions('platform:governance:write')
  @Put('adhan-config/periods/:id')
  updateAdhanPeriod(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePeriodDto,
  ) {
    return this.adhan.updatePeriod(id, dto);
  }

  @Permissions('platform:governance:write')
  @Delete('adhan-config/periods/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteAdhanPeriod(
    @Param('id', ParseIntPipe) id: number,
    @Query('previewId') previewId: string,
  ) {
    return this.adhan.deletePeriod(id, previewId);
  }
}
