import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { HijriCalendarModule } from '../hijri-calendar/hijri-calendar.module';
import { IqamaRulesModule } from '../iqama-rules/iqama-rules.module';
import { OverrideModule } from '../override/override.module';
import { PlatformModule } from '../platform/platform.module';
import { PrismaModule } from '../prisma/prisma.module';
import { ScheduleBuilderModule } from '../schedule-builder/schedule-builder.module';
import { ScheduleModule } from '../schedule/schedule.module';
import { McpAuthGuard } from './mcp-auth.guard';
import { McpController } from './mcp.controller';
import {
  McpDiscoveryController,
  McpOAuthController,
} from './mcp-oauth.controller';
import { McpOAuthService } from './mcp-oauth.service';
import { McpToolsService } from './mcp-tools.service';
import { PartnerMcpController } from './partner-mcp.controller';
import { PlatformMcpController } from './platform-mcp.controller';

@Module({
  imports: [
    AuthModule,
    ScheduleModule,
    ScheduleBuilderModule,
    IqamaRulesModule,
    HijriCalendarModule,
    OverrideModule,
    PlatformModule,
    PrismaModule,
  ],
  controllers: [
    McpController,
    McpOAuthController,
    McpDiscoveryController,
    PlatformMcpController,
    PartnerMcpController,
  ],
  providers: [McpAuthGuard, McpOAuthService, McpToolsService],
})
export class McpModule {}
