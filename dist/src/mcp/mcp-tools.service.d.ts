import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { PrismaService } from '../prisma/prisma.service';
import { PlatformService } from '../platform/platform.service';
import { ScheduleService } from '../schedule/schedule.service';
import { ScheduleBuilderService } from '../schedule-builder/schedule-builder.service';
import { IqamaRulesService } from '../iqama-rules/iqama-rules.service';
import { CalendarOverrideService } from '../hijri-calendar/calendar-override.service';
import { QiyamConfigService } from '../hijri-calendar/qiyam-config.service';
import { OverrideService } from '../override/override.service';
export declare class McpToolsService {
    private readonly prisma;
    private readonly platformService;
    private readonly scheduleService;
    private readonly scheduleBuilder;
    private readonly iqamaRulesService;
    private readonly calendarOverrideService;
    private readonly qiyamConfigService;
    private readonly overrideService;
    constructor(prisma: PrismaService, platformService: PlatformService, scheduleService: ScheduleService, scheduleBuilder: ScheduleBuilderService, iqamaRulesService: IqamaRulesService, calendarOverrideService: CalendarOverrideService, qiyamConfigService: QiyamConfigService, overrideService: OverrideService);
    private requireMasjid;
    private writeAuditLog;
    private fetchLiveScheduleSlice;
    private validateOverrideFields;
    createServer(): McpServer;
    private registerReadTools;
    private registerWriteTools;
    private registerPrompts;
}
