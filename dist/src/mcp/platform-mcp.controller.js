"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlatformMcpController = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const admin_session_guard_1 = require("../auth/admin-session.guard");
const permissions_decorator_1 = require("../auth/permissions.decorator");
const permissions_guard_1 = require("../auth/permissions.guard");
const roles_decorator_1 = require("../auth/roles.decorator");
const roles_guard_1 = require("../auth/roles.guard");
const throttle_config_1 = require("../throttle/throttle.config");
const mcp_auth_guard_1 = require("./mcp-auth.guard");
const mcp_instructions_1 = require("./mcp-instructions");
let PlatformMcpController = class PlatformMcpController {
    configService;
    constructor(configService) {
        this.configService = configService;
    }
    getSetupInfo() {
        const { configured, status } = (0, mcp_auth_guard_1.getMcpTokenConfigStatus)(this.configService);
        return {
            configured,
            tokenStatus: status,
            endpointPath: '/api/v1/mcp',
            transport: 'streamable-http',
            authMethods: [
                'Authorization: Bearer <MCP_SUPERADMIN_TOKEN>',
                'x-api-key: <MCP_SUPERADMIN_TOKEN>',
            ],
            rateLimitPerMin: throttle_config_1.ADMIN_LIMIT_PER_MIN,
            writeTenantScope: {
                masjidId: 1,
                name: 'Masjid al-Hidayah',
            },
            readTools: mcp_instructions_1.MCP_TOOL_CATALOG.filter((t) => t.access === 'read'),
            writeTools: mcp_instructions_1.MCP_TOOL_CATALOG.filter((t) => t.access === 'write'),
            prompts: mcp_instructions_1.MCP_PROMPT_CATALOG,
            setupGuides: {
                envVarName: 'MCP_SUPERADMIN_TOKEN',
                minTokenLength: mcp_auth_guard_1.MIN_MCP_TOKEN_LENGTH,
                tokenGenerationCommand: 'openssl rand -hex 32',
                claudeCodeCommand: 'claude mcp add --transport http iqama-engine <API_BASE_URL>/api/v1/mcp --header "Authorization: Bearer <MCP_SUPERADMIN_TOKEN>"',
                claudeDesktopConfig: {
                    mcpServers: {
                        'iqama-engine': {
                            command: 'npx',
                            args: [
                                '-y',
                                'mcp-remote',
                                '<API_BASE_URL>/api/v1/mcp',
                                '--header',
                                'Authorization: Bearer <MCP_SUPERADMIN_TOKEN>',
                            ],
                        },
                    },
                },
                claudeProjectName: 'Masjid al-Hidayah Schedule',
                claudeProjectSystemPrompt: mcp_instructions_1.CLAUDE_PROJECT_SYSTEM_PROMPT,
            },
        };
    }
};
exports.PlatformMcpController = PlatformMcpController;
__decorate([
    (0, common_1.Get)('setup'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], PlatformMcpController.prototype, "getSetupInfo", null);
exports.PlatformMcpController = PlatformMcpController = __decorate([
    (0, common_1.Controller)('api/v1/platform/mcp'),
    (0, common_1.UseGuards)(admin_session_guard_1.AdminSessionGuard, roles_guard_1.RolesGuard, permissions_guard_1.PermissionsGuard),
    (0, roles_decorator_1.Roles)('PLATFORM_ADMIN'),
    (0, permissions_decorator_1.Permissions)('platform:masjids:manage'),
    __metadata("design:paramtypes", [config_1.ConfigService])
], PlatformMcpController);
//# sourceMappingURL=platform-mcp.controller.js.map