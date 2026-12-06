import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { OnboardingController } from './onboarding.controller';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [OnboardingController],
})
export class OnboardingModule {}
