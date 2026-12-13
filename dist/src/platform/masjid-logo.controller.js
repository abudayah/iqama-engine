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
exports.MasjidLogoController = void 0;
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const memoryStorage = require('multer').memoryStorage;
const admin_session_guard_1 = require("../auth/admin-session.guard");
const auth_service_1 = require("../auth/auth.service");
const auth_crypto_1 = require("../auth/auth.crypto");
const permissions_guard_1 = require("../auth/permissions.guard");
const permissions_decorator_1 = require("../auth/permissions.decorator");
const prisma_service_1 = require("../prisma/prisma.service");
const masjid_logo_service_1 = require("../storage/masjid-logo.service");
let MasjidLogoController = class MasjidLogoController {
    prisma;
    logos;
    authService;
    constructor(prisma, logos, authService) {
        this.prisma = prisma;
        this.logos = logos;
        this.authService = authService;
    }
    tenant(req, header) {
        if (['MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR'].includes(req.principal?.role ?? '') &&
            req.principal?.masjidId) {
            return req.principal.masjidId;
        }
        if (req.principal?.role === 'PLATFORM_ADMIN' &&
            header &&
            /^\d+$/.test(header) &&
            Number(header) > 0) {
            return Number(header);
        }
        throw new common_1.BadRequestException('Platform admins must provide x-masjid-id; partner admins are bound to their own masjid');
    }
    async upload(file, req, headerId) {
        const masjidId = this.tenant(req, headerId);
        if (!file?.buffer?.length)
            throw new common_1.BadRequestException('An image file is required');
        let saved;
        try {
            saved = await this.logos.save(masjidId, file.buffer);
        }
        catch {
            throw new common_1.BadRequestException('Upload must be a valid PNG, JPEG or WebP image');
        }
        const before = await this.prisma.masjid.findUnique({
            where: { id: masjidId },
        });
        if (!before) {
            await this.logos.delete(saved.key);
            throw new common_1.NotFoundException('Masjid not found');
        }
        const updatedAt = new Date();
        const logoUrl = `/api/v1/masjids/${before.slug}/logo?v=${updatedAt.getTime()}`;
        try {
            await this.prisma.$transaction([
                this.prisma.masjid.update({
                    where: { id: masjidId },
                    data: {
                        logoKey: saved.key,
                        logoUrl,
                        logoMimeType: saved.mimeType,
                        logoUpdatedAt: updatedAt,
                    },
                }),
                this.prisma.auditLog.create({
                    data: {
                        actorId: req.principal.actorId,
                        actorRole: req.principal.role,
                        masjidId,
                        action: 'MASJID_LOGO_UPDATED',
                        resourceType: 'Masjid',
                        resourceId: String(masjidId),
                        beforeJson: JSON.stringify({ logoKey: before.logoKey }),
                        afterJson: JSON.stringify({
                            logoKey: saved.key,
                            bytes: saved.bytes,
                        }),
                    },
                }),
            ]);
        }
        catch (error) {
            await this.logos.delete(saved.key);
            throw error;
        }
        await this.logos.delete(before.logoKey);
        return { logoUrl, logoUpdatedAt: updatedAt };
    }
    async remove(req, headerId) {
        const masjidId = this.tenant(req, headerId);
        const before = await this.prisma.masjid.findUnique({
            where: { id: masjidId },
        });
        if (!before)
            throw new common_1.NotFoundException('Masjid not found');
        await this.prisma.$transaction([
            this.prisma.masjid.update({
                where: { id: masjidId },
                data: {
                    logoKey: null,
                    logoUrl: null,
                    logoMimeType: null,
                    logoUpdatedAt: null,
                },
            }),
            this.prisma.auditLog.create({
                data: {
                    actorId: req.principal.actorId,
                    actorRole: req.principal.role,
                    masjidId,
                    action: 'MASJID_LOGO_DELETED',
                    resourceType: 'Masjid',
                    resourceId: String(masjidId),
                    beforeJson: JSON.stringify({ logoKey: before.logoKey }),
                },
            }),
        ]);
        await this.logos.delete(before.logoKey);
    }
    async publicLogo(slug, req, response) {
        const masjid = await this.prisma.masjid.findUnique({ where: { slug } });
        if (!masjid ||
            !masjid.isActive ||
            masjid.status === 'SUSPENDED' ||
            !masjid.logoKey) {
            throw new common_1.NotFoundException('Masjid logo not found');
        }
        const isPendingPreview = masjid.status === 'PENDING_APPROVAL';
        if (isPendingPreview) {
            const token = (0, auth_crypto_1.parseCookie)(req.headers?.cookie, 'iqama_session');
            const session = token && this.authService
                ? await this.authService.authenticateSession(token)
                : null;
            const canPreview = session &&
                (session.role === 'PLATFORM_ADMIN' || session.masjidId === masjid.id);
            if (!canPreview) {
                throw new common_1.NotFoundException('Masjid logo not found');
            }
        }
        else if (masjid.status !== 'ACTIVE') {
            throw new common_1.NotFoundException('Masjid logo not found');
        }
        const bytes = await this.logos.read(masjid.logoKey);
        response.setHeader('Content-Type', 'image/webp');
        response.setHeader('Cache-Control', isPendingPreview ? 'private, no-store' : 'public, max-age=86400');
        response.setHeader('X-Content-Type-Options', 'nosniff');
        return new common_1.StreamableFile(bytes);
    }
};
exports.MasjidLogoController = MasjidLogoController;
__decorate([
    (0, common_1.Post)('api/v1/partner/admin/masjid/logo'),
    (0, common_1.UseGuards)(admin_session_guard_1.AdminSessionGuard, permissions_guard_1.PermissionsGuard),
    (0, permissions_decorator_1.Permissions)('masjid:profile:write'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', {
        storage: memoryStorage(),
        limits: { fileSize: 2 * 1024 * 1024, files: 1 },
    })),
    __param(0, (0, common_1.UploadedFile)()),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Headers)('x-masjid-id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, String]),
    __metadata("design:returntype", Promise)
], MasjidLogoController.prototype, "upload", null);
__decorate([
    (0, common_1.Delete)('api/v1/partner/admin/masjid/logo'),
    (0, common_1.HttpCode)(common_1.HttpStatus.NO_CONTENT),
    (0, common_1.UseGuards)(admin_session_guard_1.AdminSessionGuard, permissions_guard_1.PermissionsGuard),
    (0, permissions_decorator_1.Permissions)('masjid:profile:write'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Headers)('x-masjid-id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], MasjidLogoController.prototype, "remove", null);
__decorate([
    (0, common_1.Get)('api/v1/masjids/:slug/logo'),
    __param(0, (0, common_1.Param)('slug')),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], MasjidLogoController.prototype, "publicLogo", null);
exports.MasjidLogoController = MasjidLogoController = __decorate([
    (0, common_1.Controller)(),
    __param(2, (0, common_1.Optional)()),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService, masjid_logo_service_1.MasjidLogoService, auth_service_1.AuthService])
], MasjidLogoController);
//# sourceMappingURL=masjid-logo.controller.js.map