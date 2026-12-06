import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ScheduleBuilderModule } from '../schedule-builder/schedule-builder.module';
import { ScheduleService } from './schedule.service';
import { ScheduleController } from './schedule.controller';
import { PublicMasjidsController } from './public-masjids.controller';

@Module({
  imports: [ScheduleBuilderModule, AuthModule],
  controllers: [ScheduleController, PublicMasjidsController],
  providers: [ScheduleService],
  exports: [ScheduleService],
})
export class ScheduleModule {}
