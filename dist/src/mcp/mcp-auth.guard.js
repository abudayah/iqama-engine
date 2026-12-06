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
exports.McpAuthGuard = exports.MIN_MCP_TOKEN_LENGTH = void 0;
exports.getMcpTokenConfigStatus = getMcpTokenConfigStatus;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const crypto_1 = require("crypto");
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
    constructor(configService) {
        this.configService = configService;
    }
    canActivate(context) {
        const request = context.switchToHttp().getRequest();
        const { status } = getMcpTokenConfigStatus(this.configService);
        if (status === 'unconfigured') {
            throw new common_1.UnauthorizedException('MCP superadmin token is not configured on the server');
        }
        if (status === 'too_short') {
            throw new common_1.UnauthorizedException(`MCP superadmin token must be at least ${exports.MIN_MCP_TOKEN_LENGTH} characters`);
        }
        if (status === 'matches_admin_password') {
            throw new common_1.UnauthorizedException('MCP superadmin token must be distinct from ADMIN_PASSWORD');
        }
        const configuredToken = this.configService.get('MCP_SUPERADMIN_TOKEN') ??
            this.configService.get('app.mcpSuperadminToken');
        const incomingToken = extractIncomingToken(request);
        if (!incomingToken) {
            throw new common_1.UnauthorizedException('MCP authentication token is required');
        }
        if (!configuredToken || !safeCompare(incomingToken, configuredToken)) {
            throw new common_1.UnauthorizedException('Invalid MCP authentication token');
        }
        return true;
    }
};
exports.McpAuthGuard = McpAuthGuard;
exports.McpAuthGuard = McpAuthGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], McpAuthGuard);
//# sourceMappingURL=mcp-auth.guard.js.map