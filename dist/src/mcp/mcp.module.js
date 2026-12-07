"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.McpModule = void 0;
const common_1 = require("@nestjs/common");
const auth_module_1 = require("../auth/auth.module");
const hijri_calendar_module_1 = require("../hijri-calendar/hijri-calendar.module");
const iqama_rules_module_1 = require("../iqama-rules/iqama-rules.module");
const override_module_1 = require("../override/override.module");
const platform_module_1 = require("../platform/platform.module");
const prisma_module_1 = require("../prisma/prisma.module");
const schedule_builder_module_1 = require("../schedule-builder/schedule-builder.module");
const schedule_module_1 = require("../schedule/schedule.module");
const mcp_auth_guard_1 = require("./mcp-auth.guard");
const mcp_controller_1 = require("./mcp.controller");
const mcp_oauth_controller_1 = require("./mcp-oauth.controller");
const mcp_oauth_service_1 = require("./mcp-oauth.service");
const mcp_tools_service_1 = require("./mcp-tools.service");
const partner_mcp_controller_1 = require("./partner-mcp.controller");
const platform_mcp_controller_1 = require("./platform-mcp.controller");
let McpModule = class McpModule {
};
exports.McpModule = McpModule;
exports.McpModule = McpModule = __decorate([
    (0, common_1.Module)({
        imports: [
            auth_module_1.AuthModule,
            schedule_module_1.ScheduleModule,
            schedule_builder_module_1.ScheduleBuilderModule,
            iqama_rules_module_1.IqamaRulesModule,
            hijri_calendar_module_1.HijriCalendarModule,
            override_module_1.OverrideModule,
            platform_module_1.PlatformModule,
            prisma_module_1.PrismaModule,
        ],
        controllers: [
            mcp_controller_1.McpController,
            mcp_oauth_controller_1.McpOAuthController,
            mcp_oauth_controller_1.McpDiscoveryController,
            platform_mcp_controller_1.PlatformMcpController,
            partner_mcp_controller_1.PartnerMcpController,
        ],
        providers: [mcp_auth_guard_1.McpAuthGuard, mcp_oauth_service_1.McpOAuthService, mcp_tools_service_1.McpToolsService],
    })
], McpModule);
//# sourceMappingURL=mcp.module.js.map