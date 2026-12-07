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
exports.McpAuthGuard = exports.MIN_MCP_TOKEN_LENGTH = void 0;
exports.getMcpTokenConfigStatus = getMcpTokenConfigStatus;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const crypto_1 = require("crypto");
const mcp_oauth_service_1 = require("./mcp-oauth.service");
exports.MIN_MCP_TOKEN_LENGTH = 32;
function safeCompare(a, b) {
    const ha = (0, crypto_1.createHash)('sha256').update(a).digest();
    const hb = (0, crypto_1.createHash)('sha256').update(b).digest();
    return (0, crypto_1.timingSafeEqual)(ha, hb);
}
function firstHeaderValue(header) {
    if (typeof header === 'string')
        return header;
    if (Array.isArray(header) && header.length > 0) {
        return typeof header[0] === 'string' ? header[0] : undefined;
    }
    return undefined;
}
function extractIncomingToken(request) {
    const authHeader = firstHeaderValue(request.headers['authorization']);
    if (authHeader) {
        const match = /^\s*bearer\s+(.+?)\s*$/i.exec(authHeader);
        if (match?.[1]) {
            return match[1];
        }
    }
    const apiKeyHeader = firstHeaderValue(request.headers['x-api-key']);
    if (apiKeyHeader && apiKeyHeader.trim().length > 0) {
        return apiKeyHeader.trim();
    }
    return undefined;
}
function getMcpTokenConfigStatus(configService) {
    const token = configService.get('MCP_SUPERADMIN_TOKEN') ??
        configService.get('app.mcpSuperadminToken');
    if (!token || token.length === 0) {
        return { configured: false, status: 'unconfigured' };
    }
    if (token.length < exports.MIN_MCP_TOKEN_LENGTH) {
        return { configured: false, status: 'too_short' };
    }
    const adminPassword = configService.get('ADMIN_PASSWORD');
    if (adminPassword && safeCompare(token, adminPassword)) {
        return { configured: false, status: 'matches_admin_password' };
    }
    return { configured: true, status: 'ready' };
}
let McpAuthGuard = class McpAuthGuard {
    configService;
    oauthService;
    constructor(configService, oauthService) {
        this.configService = configService;
        this.oauthService = oauthService;
    }
    rejectWithChallenge(request, response, message) {
        if (response && typeof response.setHeader === 'function') {
            const origin = (0, mcp_oauth_service_1.resolvePublicOrigin)(request);
            response.setHeader('WWW-Authenticate', `Bearer realm="iqama-engine", resource_metadata="${origin}/api/v1/mcp/.well-known/oauth-protected-resource"`);
        }
        throw new common_1.UnauthorizedException(message);
    }
    async canActivate(context) {
        const http = context.switchToHttp();
        const request = http.getRequest();
        const response = typeof http.getResponse === 'function'
            ? http.getResponse()
            : undefined;
        const { status } = getMcpTokenConfigStatus(this.configService);
        const incomingToken = extractIncomingToken(request);
        if (!incomingToken) {
            if (!this.oauthService) {
                if (status === 'unconfigured') {
                    this.rejectWithChallenge(request, response, 'MCP superadmin token is not configured on the server');
                }
                if (status === 'too_short') {
                    this.rejectWithChallenge(request, response, `MCP superadmin token must be at least ${exports.MIN_MCP_TOKEN_LENGTH} characters`);
                }
                if (status === 'matches_admin_password') {
                    this.rejectWithChallenge(request, response, 'MCP superadmin token must be distinct from ADMIN_PASSWORD');
                }
            }
            this.rejectWithChallenge(request, response, 'MCP authentication token is required');
        }
        if (status === 'ready') {
            const configuredToken = this.configService.get('MCP_SUPERADMIN_TOKEN') ??
                this.configService.get('app.mcpSuperadminToken');
            if (configuredToken && safeCompare(incomingToken, configuredToken)) {
                const principal = {
                    kind: 'superadmin',
                    authMethod: 'static-token',
                    actorId: null,
                    actorRole: 'MCP_SUPERADMIN',
                    email: null,
                    masjidId: 1,
                    scope: 'mcp:superadmin',
                };
                request.mcpPrincipal = principal;
                return true;
            }
        }
        if (this.oauthService) {
            const principal = await this.oauthService.verifyAccessToken(incomingToken);
            if (principal) {
                request.mcpPrincipal = principal;
                return true;
            }
        }
        else {
            if (status === 'unconfigured') {
                this.rejectWithChallenge(request, response, 'MCP superadmin token is not configured on the server');
            }
            if (status === 'too_short') {
                this.rejectWithChallenge(request, response, `MCP superadmin token must be at least ${exports.MIN_MCP_TOKEN_LENGTH} characters`);
            }
            if (status === 'matches_admin_password') {
                this.rejectWithChallenge(request, response, 'MCP superadmin token must be distinct from ADMIN_PASSWORD');
            }
        }
        this.rejectWithChallenge(request, response, 'Invalid MCP authentication token');
    }
};
exports.McpAuthGuard = McpAuthGuard;
exports.McpAuthGuard = McpAuthGuard = __decorate([
    (0, common_1.Injectable)(),
    __param(1, (0, common_1.Optional)()),
    __metadata("design:paramtypes", [config_1.ConfigService, mcp_oauth_service_1.McpOAuthService])
], McpAuthGuard);
//# sourceMappingURL=mcp-auth.guard.js.map