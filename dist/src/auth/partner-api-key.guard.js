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
exports.PartnerApiKeyGuard = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const core_1 = require("@nestjs/core");
const partner_scopes_decorator_1 = require("./partner-scopes.decorator");
const auth_crypto_1 = require("./auth.crypto");
let PartnerApiKeyGuard = class PartnerApiKeyGuard {
    prisma;
    reflector;
    constructor(prisma, reflector) {
        this.prisma = prisma;
        this.reflector = reflector;
    }
    async canActivate(context) {
        const request = context.switchToHttp().getRequest();
        const value = request.headers['x-api-key'];
        if (!value || Array.isArray(value))
            throw new common_1.UnauthorizedException('A masjid API key is required');
        const credential = await this.prisma.apiCredential.findUnique({
            where: { keyHash: (0, auth_crypto_1.sha256)(value) },
            include: { masjid: true },
        });
        if (!credential ||
            credential.revokedAt ||
            (credential.expiresAt && credential.expiresAt <= new Date()) ||
            !credential.masjid.isActive ||
            credential.masjid.status !== 'ACTIVE') {
            throw new common_1.UnauthorizedException('Invalid or inactive masjid API key');
        }
        const scopes = JSON.parse(credential.scopes);
        const required = this.reflector.getAllAndOverride(partner_scopes_decorator_1.PARTNER_SCOPES_KEY, [context.getHandler(), context.getClass()]) ?? ['schedule:read'];
        if (required.some((scope) => !scopes.includes(scope)))
            throw new common_1.ForbiddenException(`API key lacks required scope: ${required.join(', ')}`);
        request.principal = {
            actorId: credential.createdBy ?? 0,
            email: credential.name,
            role: 'MASJID_ADMIN',
            masjidId: credential.masjidId,
            authType: 'api-key',
            scopes,
        };
        void this.prisma.apiCredential
            .update({
            where: { id: credential.id },
            data: { lastUsedAt: new Date() },
        })
            .catch(() => undefined);
        return true;
    }
};
exports.PartnerApiKeyGuard = PartnerApiKeyGuard;
exports.PartnerApiKeyGuard = PartnerApiKeyGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService, core_1.Reflector])
], PartnerApiKeyGuard);
//# sourceMappingURL=partner-api-key.guard.js.map