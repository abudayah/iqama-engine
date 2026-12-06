import { forwardRef, Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { ScheduleBuilderModule } from '../schedule-builder/schedule-builder.module';
import { OverrideService } from './override.service';

@Module({
  imports: [PrismaModule, forwardRef(() => ScheduleBuilderModule)],
  providers: [OverrideService],
  exports: [OverrideService],
})
export class OverrideModule {}
