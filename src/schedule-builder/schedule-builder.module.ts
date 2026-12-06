import { forwardRef, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AdhanModule } from '../adhan/adhan.module';
import { OverrideModule } from '../override/override.module';
import { PrismaModule } from '../prisma/prisma.module';
import { QiyamConfigService } from '../hijri-calendar/qiyam-config.service';
import { ScheduleBuilderService } from './schedule-builder.service';

@Module({
  imports: [
    ConfigModule,
    AdhanModule,
    forwardRef(() => OverrideModule),
    PrismaModule,
  ],
  providers: [ScheduleBuilderService, QiyamConfigService],
  exports: [ScheduleBuilderService],
})
export class ScheduleBuilderModule {}
