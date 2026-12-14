import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CacheModule } from '@nestjs/cache-manager';
import { appConfig } from './config/app.config';
import { ScheduleModule } from './schedule/schedule.module';
import { AuthModule } from './auth/auth.module';
import { PlatformModule } from './platform/platform.module';
import { OnboardingModule } from './onboarding/onboarding.module';
import { AdminModule } from './admin/admin.module';
import { HealthModule } from './health/health.module';
import { HijriCalendarModule } from './hijri-calendar/hijri-calendar.module';
import { AdhanConfigModule } from './adhan-config/adhan-config.module';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { THROTTLER_OPTIONS } from './throttle/throttle.config';
import { IqamaRulesModule } from './iqama-rules/iqama-rules.module';
import { McpModule } from './mcp/mcp.module';
import { PlacesModule } from './places/places.module';
import { join } from 'path';
import { createObserveModule } from '@nestjs/observe';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: join(__dirname, '..', '..', '.env'),
      load: [appConfig],
    }),
    CacheModule.register({
      isGlobal: true,
      ttl: 10 * 60 * 1000, // 10-minute safety-net TTL (ms for cache-manager v5)
      max: 5000, // Allow multiple tenant/month cache entries
    }),
    ThrottlerModule.forRoot(THROTTLER_OPTIONS),
    AuthModule,
    PlatformModule,
    OnboardingModule,
    ScheduleModule,
    AdminModule,
    HealthModule,
    HijriCalendarModule,
    AdhanConfigModule,
    IqamaRulesModule,
    McpModule,
    PlacesModule,
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'iqama-engine',
    }),
  ],
  controllers: [],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
