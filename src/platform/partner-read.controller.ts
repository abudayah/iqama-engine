import {
  Controller,
  Get,
  NotFoundException,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { PartnerApiKeyGuard } from '../auth/partner-api-key.guard';
import { PartnerScopes } from '../auth/partner-scopes.decorator';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { CalendarOverrideService } from '../hijri-calendar/calendar-override.service';
import { QiyamConfigService } from '../hijri-calendar/qiyam-config.service';
import { AdhanConfigService } from '../adhan-config/adhan-config.service';
import { PrismaService } from '../prisma/prisma.service';
import { getHijriComponents } from '../hijri-calendar/hijri-utils';
import dayjs from '../dayjs';

@Controller('api/v1/partner')
@UseGuards(PartnerApiKeyGuard)
@PartnerScopes('hijri:read')
export class PartnerReadController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly calendar: CalendarOverrideService,
    private readonly qiyam: QiyamConfigService,
    private readonly adhan: AdhanConfigService,
  ) {}

  private async requireMasjid(req: AuthenticatedRequest) {
    const masjid = await this.prisma.masjid.findUnique({
      where: { id: req.principal!.masjidId! },
    });
    if (!masjid) throw new NotFoundException('Masjid not found');
    return masjid;
  }

  @Get('governance/adhan-config')
  getAdhan() {
    return this.adhan.getConfig();
  }

  @Get('governance/hijri-calendar')
  async getHijri(@Req() req: AuthenticatedRequest) {
    const masjid = await this.requireMasjid(req);
    return this.calendar.getStatus(masjid.timezone);
  }

  @Get('hijri-calendar/eid-prayers')
  async getEid(@Req() req: AuthenticatedRequest, @Query('date') date?: string) {
    const masjid = await this.requireMasjid(req);
    const today =
      date && /^\d{4}-\d{2}-\d{2}$/.test(date)
        ? date
        : dayjs().tz(masjid.timezone).format('YYYY-MM-DD');
    return this.calendar.getEidPrayers(
      today,
      false,
      masjid.id,
      masjid.timezone,
    );
  }

  @Get('hijri-calendar/qiyam-config')
  async getQiyam(@Req() req: AuthenticatedRequest) {
    const masjid = await this.requireMasjid(req);
    const hijriYear = getHijriComponents(dayjs().tz(masjid.timezone)).year;
    return this.qiyam.getForYear(hijriYear, masjid.id);
  }
}
