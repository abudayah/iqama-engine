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
exports.McpDiscoveryController = exports.McpOAuthController = void 0;
const common_1 = require("@nestjs/common");
const throttler_1 = require("@nestjs/throttler");
const class_validator_1 = require("class-validator");
const admin_session_guard_1 = require("../auth/admin-session.guard");
const roles_decorator_1 = require("../auth/roles.decorator");
const roles_guard_1 = require("../auth/roles.guard");
const mcp_oauth_service_1 = require("./mcp-oauth.service");
class ApproveMcpOAuthDto {
    client_id;
    redirect_uri;
    code_challenge;
    code_challenge_method;
    state;
    scope;
    resource;
}
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], ApproveMcpOAuthDto.prototype, "client_id", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], ApproveMcpOAuthDto.prototype, "redirect_uri", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], ApproveMcpOAuthDto.prototype, "code_challenge", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], ApproveMcpOAuthDto.prototype, "code_challenge_method", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], ApproveMcpOAuthDto.prototype, "state", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], ApproveMcpOAuthDto.prototype, "scope", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], ApproveMcpOAuthDto.prototype, "resource", void 0);
class RevokeMcpOAuthDto {
    token;
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], RevokeMcpOAuthDto.prototype, "token", void 0);
let McpOAuthController = class McpOAuthController {
    oauth;
    constructor(oauth) {
        this.oauth = oauth;
    }
    authServerMetadata(req, res) {
        res.setHeader('Access-Control-Allow-Origin', '*');
        return this.oauth.getAuthorizationServerMetadata((0, mcp_oauth_service_1.resolvePublicOrigin)(req));
    }
    openIdConfig(req, res) {
        res.setHeader('Access-Control-Allow-Origin', '*');
        return this.oauth.getAuthorizationServerMetadata((0, mcp_oauth_service_1.resolvePublicOrigin)(req));
    }
    register(body) {
        return this.oauth.registerClient(body);
    }
    async authorize(query, req, res) {
        const validated = await this.oauth.validateAuthorizeParams(query);
        const frontendOrigin = (0, mcp_oauth_service_1.resolveFrontendOrigin)(req);
        const consentUrl = new URL('/admin/mcp-authorize', frontendOrigin);
        consentUrl.searchParams.set('client_id', validated.clientId);
        consentUrl.searchParams.set('redirect_uri', validated.redirectUri);
        consentUrl.searchParams.set('code_challenge', validated.codeChallenge);
        consentUrl.searchParams.set('code_challenge_method', validated.codeChallengeMethod);
        if (validated.state)
            consentUrl.searchParams.set('state', validated.state);
        if (validated.scope)
            consentUrl.searchParams.set('scope', validated.scope);
        if (validated.resource) {
            consentUrl.searchParams.set('resource', validated.resource);
        }
        res.redirect(common_1.HttpStatus.FOUND, consentUrl.toString());
    }
    async authorizeInfo(query, req) {
        const principal = req.principal;
        if (!principal) {
            throw new common_1.ForbiddenException('Not authenticated');
        }
        return this.oauth.getAuthorizeInfo(query, principal.actorId);
    }
    approve(dto, req) {
        return this.oauth.approveAuthorization(dto, req.principal.actorId);
    }
    token(body, req) {
        const merged = { ...body };
        const authHeader = req.headers['authorization'];
        if (typeof authHeader === 'string' && /^basic\s+/i.test(authHeader)) {
            const decoded = Buffer.from(authHeader.replace(/^basic\s+/i, '').trim(), 'base64').toString('utf8');
            const sep = decoded.indexOf(':');
            if (sep > 0) {
                if (!merged.client_id)
                    merged.client_id = decoded.slice(0, sep);
                if (!merged.client_secret) {
                    merged.client_secret = decoded.slice(sep + 1);
                }
            }
        }
        return this.oauth.exchangeToken(merged);
    }
    async revoke(dto) {
        await this.oauth.revokeToken(dto.token);
        return { revoked: true };
    }
    async listConnections(req) {
        const actorId = req.principal.actorId;
        const connections = await this.oauth.listConnections(actorId);
        return { connections };
    }
    async revokeConnection(tokenId, req) {
        const principal = req.principal;
        try {
            await this.oauth.revokeConnection(tokenId, principal.actorId, principal.role, principal.masjidId ?? null);
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            if (msg.includes('not found')) {
                throw new common_1.NotFoundException('Connection not found or already revoked');
            }
            throw err;
        }
        return { revoked: true };
    }
};
exports.McpOAuthController = McpOAuthController;
__decorate([
    (0, common_1.Get)('.well-known/oauth-authorization-server'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], McpOAuthController.prototype, "authServerMetadata", null);
__decorate([
    (0, common_1.Get)('.well-known/openid-configuration'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], McpOAuthController.prototype, "openIdConfig", null);
__decorate([
    (0, common_1.Post)('register'),
    (0, throttler_1.Throttle)({ default: { limit: 10, ttl: 60_000 } }),
    (0, common_1.HttpCode)(common_1.HttpStatus.CREATED),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], McpOAuthController.prototype, "register", null);
__decorate([
    (0, common_1.Get)('authorize'),
    __param(0, (0, common_1.Query)()),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object]),
    __metadata("design:returntype", Promise)
], McpOAuthController.prototype, "authorize", null);
__decorate([
    (0, common_1.Get)('authorize/info'),
    (0, common_1.UseGuards)(admin_session_guard_1.AdminSessionGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)('PLATFORM_ADMIN', 'MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR'),
    __param(0, (0, common_1.Query)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], McpOAuthController.prototype, "authorizeInfo", null);
__decorate([
    (0, common_1.Post)('approve'),
    (0, common_1.UseGuards)(admin_session_guard_1.AdminSessionGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)('PLATFORM_ADMIN', 'MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR'),
    (0, throttler_1.Throttle)({ admin: { limit: 15, ttl: 60_000 } }),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [ApproveMcpOAuthDto, Object]),
    __metadata("design:returntype", void 0)
], McpOAuthController.prototype, "approve", null);
__decorate([
    (0, common_1.Post)('token'),
    (0, throttler_1.Throttle)({ default: { limit: 30, ttl: 60_000 } }),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], McpOAuthController.prototype, "token", null);
__decorate([
    (0, common_1.Post)('revoke'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [RevokeMcpOAuthDto]),
    __metadata("design:returntype", Promise)
], McpOAuthController.prototype, "revoke", null);
__decorate([
    (0, common_1.Get)('connections'),
    (0, common_1.UseGuards)(admin_session_guard_1.AdminSessionGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)('PLATFORM_ADMIN', 'MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR'),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], McpOAuthController.prototype, "listConnections", null);
__decorate([
    (0, common_1.Post)('connections/:id/revoke'),
    (0, common_1.UseGuards)(admin_session_guard_1.AdminSessionGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)('PLATFORM_ADMIN', 'MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", Promise)
], McpOAuthController.prototype, "revokeConnection", null);
exports.McpOAuthController = McpOAuthController = __decorate([
    (0, common_1.Controller)('api/v1/mcp/oauth'),
    __metadata("design:paramtypes", [mcp_oauth_service_1.McpOAuthService])
], McpOAuthController);
let McpDiscoveryController = class McpDiscoveryController {
    oauth;
    constructor(oauth) {
        this.oauth = oauth;
    }
    protectedResourceNested(req, res) {
        res.setHeader('Access-Control-Allow-Origin', '*');
        return this.oauth.getProtectedResourceMetadata((0, mcp_oauth_service_1.resolvePublicOrigin)(req));
    }
    protectedResourceRoot(req, res) {
        res.setHeader('Access-Control-Allow-Origin', '*');
        return this.oauth.getProtectedResourceMetadata((0, mcp_oauth_service_1.resolvePublicOrigin)(req));
    }
    protectedResourcePath(req, res) {
        res.setHeader('Access-Control-Allow-Origin', '*');
        return this.oauth.getProtectedResourceMetadata((0, mcp_oauth_service_1.resolvePublicOrigin)(req));
    }
    authServerRoot(req, res) {
        res.setHeader('Access-Control-Allow-Origin', '*');
        return this.oauth.getAuthorizationServerMetadata((0, mcp_oauth_service_1.resolvePublicOrigin)(req));
    }
    authServerPath(req, res) {
        res.setHeader('Access-Control-Allow-Origin', '*');
        return this.oauth.getAuthorizationServerMetadata((0, mcp_oauth_service_1.resolvePublicOrigin)(req));
    }
};
exports.McpDiscoveryController = McpDiscoveryController;
__decorate([
    (0, common_1.Get)('api/v1/mcp/.well-known/oauth-protected-resource'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], McpDiscoveryController.prototype, "protectedResourceNested", null);
__decorate([
    (0, common_1.Get)('.well-known/oauth-protected-resource'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], McpDiscoveryController.prototype, "protectedResourceRoot", null);
__decorate([
    (0, common_1.Get)('.well-known/oauth-protected-resource/api/v1/mcp'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], McpDiscoveryController.prototype, "protectedResourcePath", null);
__decorate([
    (0, common_1.Get)('.well-known/oauth-authorization-server'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], McpDiscoveryController.prototype, "authServerRoot", null);
__decorate([
    (0, common_1.Get)('.well-known/oauth-authorization-server/api/v1/mcp/oauth'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], McpDiscoveryController.prototype, "authServerPath", null);
exports.McpDiscoveryController = McpDiscoveryController = __decorate([
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [mcp_oauth_service_1.McpOAuthService])
], McpDiscoveryController);
//# sourceMappingURL=mcp-oauth.controller.js.map