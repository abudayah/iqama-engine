import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { PlatformModule } from '../platform/platform.module';
import { OnboardingController } from './onboarding.controller';

@Module({
  imports: [PrismaModule, AuthModule, PlatformModule],
  controllers: [OnboardingController],
})
export class OnboardingModule {}
