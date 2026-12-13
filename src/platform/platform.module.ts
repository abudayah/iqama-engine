import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { PlatformController } from './platform.controller';
import { PlatformUsersController } from './platform-users.controller';
import { PlatformService } from './platform.service';
import { PartnerAdminController } from './partner-admin.controller';
import { PartnerReadController } from './partner-read.controller';
import { ScheduleBuilderModule } from '../schedule-builder/schedule-builder.module';
import { OverrideModule } from '../override/override.module';
import { IqamaRulesModule } from '../iqama-rules/iqama-rules.module';
import { HijriCalendarModule } from '../hijri-calendar/hijri-calendar.module';
import { AdhanConfigModule } from '../adhan-config/adhan-config.module';
import { MasjidLogoController } from './masjid-logo.controller';
import { MasjidLogoService } from '../storage/masjid-logo.service';
import { PartnerCredentialsController } from './partner-credentials.controller';
import { PartnerStaffController } from './partner-staff.controller';
import { PlatformAccessRequestsController } from './platform-access-requests.controller';
import {
  NotificationsController,
  MasjidOnboardingRequestsController,
  PlatformMasjidOnboardingRequestsController,
} from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { MailModule } from '../mail/mail.module';
@Module({
  imports: [
    PrismaModule,
    AuthModule,
    MailModule,
    ScheduleBuilderModule,
    OverrideModule,
    IqamaRulesModule,
    HijriCalendarModule,
    AdhanConfigModule,
  ],
  controllers: [
    PlatformController,
    PlatformUsersController,
    PartnerAdminController,
    PartnerReadController,
    MasjidLogoController,
    PartnerCredentialsController,
    PartnerStaffController,
    PlatformAccessRequestsController,
    NotificationsController,
    MasjidOnboardingRequestsController,
    PlatformMasjidOnboardingRequestsController,
  ],
  providers: [PlatformService, MasjidLogoService, NotificationsService],
  exports: [PlatformService, MasjidLogoService, NotificationsService],
})
export class PlatformModule {}
