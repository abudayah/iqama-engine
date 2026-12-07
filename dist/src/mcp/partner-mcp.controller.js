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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PartnerMcpController = void 0;
const common_1 = require("@nestjs/common");
const admin_session_guard_1 = require("../auth/admin-session.guard");
const permissions_1 = require("../auth/permissions");
const roles_decorator_1 = require("../auth/roles.decorator");
const roles_guard_1 = require("../auth/roles.guard");
const prisma_service_1 = require("../prisma/prisma.service");
const throttle_config_1 = require("../throttle/throttle.config");
const mcp_instructions_1 = require("./mcp-instructions");
const mcp_oauth_service_1 = require("./mcp-oauth.service");
const PARTNER_ROLES = new Set([
    'MASJID_OWNER',
    'MASJID_ADMIN',
    'MASJID_EDITOR',
]);
let PartnerMcpController = class PartnerMcpController {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async getSetupInfo(req, xMasjidIdHeader) {
        const principal = req.principal;
        const isPartner = PARTNER_ROLES.has(principal.role);
        let masjidId;
        if (isPartner) {
            if (!principal.masjidId) {
                throw new common_1.BadRequestException('Partner account has no associated masjid');
            }
            masjidId = principal.masjidId;
        }
        else if (xMasjidIdHeader !== undefined && xMasjidIdHeader !== '') {
            if (!/^\d+$/.test(xMasjidIdHeader) || Number(xMasjidIdHeader) <= 0) {
                throw new common_1.BadRequestException('x-masjid-id must be a positive integer');
            }
            masjidId = Number(xMasjidIdHeader);
        }
        else {
            masjidId = 1;
        }
        const masjid = await this.prisma.masjid.findUnique({
            where: { id: masjidId },
            select: {
                id: true,
                slug: true,
                name: true,
                timezone: true,
                status: true,
            },
        });
        if (!masjid) {
            throw new common_1.NotFoundException(`Masjid #${masjidId} not found`);
        }
        const scope = isPartner ? mcp_oauth_service_1.MCP_PARTNER_SCOPE : mcp_oauth_service_1.MCP_SUPERADMIN_SCOPE;
        const catalogPrincipal = isPartner
            ? {
                kind: 'partner',
                authMethod: 'oauth',
                actorId: principal.actorId,
                actorRole: principal.role,
                email: principal.email,
                masjidId: masjid.id,
                masjidName: masjid.name,
                masjidSlug: masjid.slug,
                masjidTimezone: masjid.timezone,
                masjidStatus: masjid.status,
                permissions: permissions_1.ROLE_PERMISSIONS[principal.role] ??
                    [],
                scope: 'mcp:partner',
            }
            : {
                kind: 'superadmin',
                authMethod: 'oauth',
                actorId: principal.actorId,
                actorRole: 'PLATFORM_ADMIN',
                email: principal.email,
                masjidId: 1,
                scope: 'mcp:superadmin',
            };
        const allTools = (0, mcp_instructions_1.getToolCatalogForPrincipal)(catalogPrincipal);
        const readTools = allTools.filter((t) => t.access === 'read');
        const writeTools = allTools.filter((t) => t.access === 'write');
        const prompts = (0, mcp_instructions_1.getPromptCatalogForPrincipal)(catalogPrincipal);
        const apiBaseUrl = (0, mcp_oauth_service_1.resolvePublicOrigin)(req);
        return {
            endpointPath: '/api/v1/mcp',
            transport: 'streamable-http',
            authMethod: 'oauth2',
            scope,
            rateLimitPerMin: throttle_config_1.ADMIN_LIMIT_PER_MIN,
            masjid: {
                id: masjid.id,
                slug: masjid.slug,
                name: masjid.name,
                timezone: masjid.timezone,
                status: masjid.status,
            },
            readTools,
            writeTools,
            prompts,
            setupGuides: {
                connectorUrl: `${apiBaseUrl}/api/v1/mcp`,
                claudeCodeCommand: `claude mcp add --transport http iqama-engine ${apiBaseUrl}/api/v1/mcp`,
                claudeProjectName: `${masjid.name} Schedule`,
                claudeProjectSystemPrompt: isPartner
                    ? (0, mcp_instructions_1.buildPartnerClaudeProjectPrompt)(masjid.name, masjid.timezone)
                    : mcp_instructions_1.CLAUDE_PROJECT_SYSTEM_PROMPT,
            },
        };
    }
};
exports.PartnerMcpController = PartnerMcpController;
__decorate([
    (0, common_1.Get)('setup'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Headers)('x-masjid-id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], PartnerMcpController.prototype, "getSetupInfo", null);
exports.PartnerMcpController = PartnerMcpController = __decorate([
    (0, common_1.Controller)('api/v1/partner/admin/mcp'),
    (0, common_1.UseGuards)(admin_session_guard_1.AdminSessionGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)('PLATFORM_ADMIN', 'MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], PartnerMcpController);
//# sourceMappingURL=partner-mcp.controller.js.map