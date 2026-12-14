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
exports.OnboardingController = void 0;
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const memoryStorage = require('multer').memoryStorage;
const class_validator_1 = require("class-validator");
const admin_session_guard_1 = require("../auth/admin-session.guard");
const prisma_service_1 = require("../prisma/prisma.service");
const throttler_1 = require("@nestjs/throttler");
const iqama_rules_seed_1 = require("../iqama-rules/iqama-rules.seed");
const notifications_service_1 = require("../platform/notifications.service");
const masjid_logo_service_1 = require("../storage/masjid-logo.service");
const website_url_1 = require("../common/website-url");
class CreateMasjidOnboardingDto {
    name;
    slug;
    address;
    websiteUrl;
    latitude;
    longitude;
    timezone;
    themeColor;
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(2),
    __metadata("design:type", String)
], CreateMasjidOnboardingDto.prototype, "name", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    __metadata("design:type", String)
], CreateMasjidOnboardingDto.prototype, "slug", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateMasjidOnboardingDto.prototype, "address", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(500),
    __metadata("design:type", String)
], CreateMasjidOnboardingDto.prototype, "websiteUrl", void 0);
__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(-90),
    (0, class_validator_1.Max)(90),
    __metadata("design:type", Number)
], CreateMasjidOnboardingDto.prototype, "latitude", void 0);
__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(-180),
    (0, class_validator_1.Max)(180),
    __metadata("design:type", Number)
], CreateMasjidOnboardingDto.prototype, "longitude", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateMasjidOnboardingDto.prototype, "timezone", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^#[0-9a-fA-F]{6}$/),
    __metadata("design:type", String)
], CreateMasjidOnboardingDto.prototype, "themeColor", void 0);
class CreateAccessRequestDto {
    masjidId;
    requestedMasjidName;
    message;
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], CreateAccessRequestDto.prototype, "masjidId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(120),
    __metadata("design:type", String)
], CreateAccessRequestDto.prototype, "requestedMasjidName", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(10),
    (0, class_validator_1.MaxLength)(500),
    __metadata("design:type", String)
], CreateAccessRequestDto.prototype, "message", void 0);
let OnboardingController = class OnboardingController {
    prisma;
    notifications;
    logos;
    constructor(prisma, notifications, logos) {
        this.prisma = prisma;
        this.notifications = notifications;
        this.logos = logos;
    }
    assertPendingUser(principal) {
        if (!principal ||
            principal.role !== 'PENDING_USER' ||
            principal.masjidId !== null) {
            throw new common_1.BadRequestException('Only users without a masjid can complete onboarding');
        }
        if (principal.emailVerified === false) {
            throw new common_1.ForbiddenException('Please verify your email address before continuing');
        }
        return principal;
    }
    async listAvailableMasjids(req) {
        this.assertPendingUser(req.principal);
        return this.prisma.masjid.findMany({
            where: { isActive: true, status: 'ACTIVE' },
            select: { id: true, name: true, slug: true, address: true },
            orderBy: { name: 'asc' },
        });
    }
    async getMyAccessRequest(req) {
        const principal = this.assertPendingUser(req.principal);
        const request = await this.prisma.accessRequest.findUnique({
            where: { adminAccountId: principal.actorId },
            include: {
                requestedMasjid: { select: { id: true, name: true, slug: true } },
            },
        });
        return { request };
    }
    async submitAccessRequest(dto, req) {
        const principal = this.assertPendingUser(req.principal);
        const message = dto.message.trim();
        if (message.length < 10) {
            throw new common_1.BadRequestException('Please write a short message (at least 10 characters) explaining who you are');
        }
        const requestedMasjidName = dto.requestedMasjidName?.trim() || null;
        if (!dto.masjidId &&
            (!requestedMasjidName || requestedMasjidName.length < 2)) {
            throw new common_1.BadRequestException('Choose an existing masjid or enter a masjid name');
        }
        let resolvedMasjidId = null;
        if (dto.masjidId !== undefined) {
            const masjid = await this.prisma.masjid.findFirst({
                where: { id: dto.masjidId, isActive: true, status: 'ACTIVE' },
                select: { id: true },
            });
            if (!masjid) {
                throw new common_1.NotFoundException('Selected masjid was not found');
            }
            resolvedMasjidId = masjid.id;
        }
        const result = await this.prisma.$transaction(async (tx) => {
            const existing = await tx.accessRequest.findUnique({
                where: { adminAccountId: principal.actorId },
            });
            if (existing?.status === 'APPROVED') {
                throw new common_1.ConflictException('Access request has already been approved');
            }
            const request = await tx.accessRequest.upsert({
                where: { adminAccountId: principal.actorId },
                update: {
                    requestedMasjidId: resolvedMasjidId,
                    requestedMasjidName: resolvedMasjidId ? null : requestedMasjidName,
                    message,
                    status: 'PENDING',
                    reviewedBy: null,
                    reviewedAt: null,
                    reviewNote: null,
                },
                create: {
                    adminAccountId: principal.actorId,
                    requestedMasjidId: resolvedMasjidId,
                    requestedMasjidName: resolvedMasjidId ? null : requestedMasjidName,
                    message,
                    status: 'PENDING',
                },
                include: {
                    requestedMasjid: { select: { id: true, name: true, slug: true } },
                },
            });
            await tx.auditLog.create({
                data: {
                    actorId: principal.actorId,
                    actorRole: principal.role,
                    masjidId: resolvedMasjidId,
                    action: 'ACCESS_REQUEST_SUBMITTED',
                    resourceType: 'AccessRequest',
                    resourceId: String(request.id),
                    afterJson: JSON.stringify({
                        requestedMasjidId: resolvedMasjidId,
                        requestedMasjidName: request.requestedMasjidName,
                    }),
                },
            });
            return { request };
        });
        const targetName = result.request.requestedMasjid?.name ??
            result.request.requestedMasjidName ??
            'a masjid';
        const requester = principal.email || `User #${principal.actorId}`;
        await this.notifications.notifyPlatformAdmins('ACCESS_REQUEST_SUBMITTED', 'New masjid access request', `${requester} requested access to ${targetName}.`, '/admin/platform');
        return result;
    }
    async createMasjid(dto, req) {
        const principal = req.principal;
        if (principal.role !== 'PENDING_USER' || principal.masjidId !== null) {
            throw new common_1.BadRequestException('Only users without a masjid can complete onboarding');
        }
        if (principal.emailVerified === false) {
            throw new common_1.ForbiddenException('Please verify your email address before continuing');
        }
        try {
            new Intl.DateTimeFormat('en-US', { timeZone: dto.timezone }).format();
        }
        catch {
            throw new common_1.BadRequestException('timezone must be a valid IANA timezone');
        }
        const websiteUrl = (0, website_url_1.normalizeOptionalWebsiteUrl)(dto.websiteUrl);
        const status = process.env.AUTO_APPROVE_SIGNUPS === 'true'
            ? 'ACTIVE'
            : 'PENDING_APPROVAL';
        try {
            const result = await this.prisma.$transaction(async (tx) => {
                const masjid = await tx.masjid.create({
                    data: {
                        name: dto.name.trim(),
                        slug: dto.slug,
                        address: dto.address,
                        ...(websiteUrl ? { websiteUrl } : {}),
                        latitude: dto.latitude,
                        longitude: dto.longitude,
                        timezone: dto.timezone,
                        themeColor: dto.themeColor,
                        status,
                    },
                });
                await tx.iqamaRuleVersion.create({
                    data: {
                        masjidId: masjid.id,
                        effectiveFrom: '2026-11-13',
                        settings: JSON.stringify(iqama_rules_seed_1.DEFAULT_RULE_SET),
                        createdBy: `onboarding:${principal.actorId}`,
                        reason: 'Initial self-service masjid defaults',
                    },
                });
                const claimed = await tx.adminAccount.updateMany({
                    where: {
                        id: principal.actorId,
                        role: 'PENDING_USER',
                        masjidId: null,
                    },
                    data: { role: 'MASJID_OWNER', masjidId: masjid.id },
                });
                if (claimed.count !== 1) {
                    throw new common_1.ConflictException('Account has already completed onboarding');
                }
                await tx.auditLog.create({
                    data: {
                        actorId: principal.actorId,
                        actorRole: 'MASJID_OWNER',
                        masjidId: masjid.id,
                        action: 'MASJID_SELF_REGISTERED',
                        resourceType: 'Masjid',
                        resourceId: String(masjid.id),
                        afterJson: JSON.stringify({ slug: masjid.slug, status }),
                    },
                });
                return { masjid, status, approvalRequired: status !== 'ACTIVE' };
            });
            if (result.approvalRequired) {
                const requester = principal.email || `User #${principal.actorId}`;
                await this.notifications.notifyPlatformAdmins('MASJID_PENDING_APPROVAL', 'New masjid awaiting approval', `${result.masjid.name} was registered by ${requester} and is awaiting approval.`, '/admin/platform');
            }
            return result;
        }
        catch (error) {
            if (error?.code === 'P2002') {
                throw new common_1.ConflictException('That masjid slug is already registered');
            }
            throw error;
        }
    }
    async uploadPendingMasjidLogo(file, req) {
        const principal = req.principal;
        if ((principal.role !== 'MASJID_OWNER' &&
            principal.role !== 'PENDING_USER') ||
            !principal.masjidId) {
            throw new common_1.ForbiddenException('Only users with a pending masjid can upload an onboarding logo');
        }
        const masjid = await this.prisma.masjid.findUnique({
            where: { id: principal.masjidId },
        });
        if (!masjid) {
            throw new common_1.NotFoundException('Masjid not found');
        }
        if (!masjid.isActive || masjid.status !== 'PENDING_APPROVAL') {
            throw new common_1.ForbiddenException('Logo can only be uploaded here while the masjid is pending approval');
        }
        if (!file?.buffer?.length) {
            throw new common_1.BadRequestException('An image file is required');
        }
        if (!this.logos) {
            throw new common_1.BadRequestException('Logo storage service is unavailable');
        }
        let saved;
        try {
            saved = await this.logos.save(masjid.id, file.buffer);
        }
        catch {
            throw new common_1.BadRequestException('Upload must be a valid PNG, JPEG or WebP image');
        }
        const updatedAt = new Date();
        const logoUrl = `/api/v1/masjids/${masjid.slug}/logo?v=${updatedAt.getTime()}`;
        try {
            await this.prisma.$transaction([
                this.prisma.masjid.update({
                    where: { id: masjid.id },
                    data: {
                        logoKey: saved.key,
                        logoUrl,
                        logoMimeType: saved.mimeType,
                        logoUpdatedAt: updatedAt,
                    },
                }),
                this.prisma.auditLog.create({
                    data: {
                        actorId: principal.actorId,
                        actorRole: principal.role,
                        masjidId: masjid.id,
                        action: 'MASJID_LOGO_UPDATED',
                        resourceType: 'Masjid',
                        resourceId: String(masjid.id),
                        beforeJson: JSON.stringify({ logoKey: masjid.logoKey }),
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
        await this.logos.delete(masjid.logoKey);
        return { logoUrl, logoUpdatedAt: updatedAt };
    }
};
exports.OnboardingController = OnboardingController;
__decorate([
    (0, common_1.Get)('masjids'),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], OnboardingController.prototype, "listAvailableMasjids", null);
__decorate([
    (0, common_1.Get)('access-request'),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], OnboardingController.prototype, "getMyAccessRequest", null);
__decorate([
    (0, common_1.Post)('access-request'),
    (0, throttler_1.Throttle)({ admin: { limit: 5, ttl: 300_000 } }),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [CreateAccessRequestDto, Object]),
    __metadata("design:returntype", Promise)
], OnboardingController.prototype, "submitAccessRequest", null);
__decorate([
    (0, common_1.Post)('masjid'),
    (0, throttler_1.Throttle)({ admin: { limit: 3, ttl: 300_000 } }),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [CreateMasjidOnboardingDto, Object]),
    __metadata("design:returntype", Promise)
], OnboardingController.prototype, "createMasjid", null);
__decorate([
    (0, common_1.Post)('masjid/logo'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, throttler_1.Throttle)({ admin: { limit: 10, ttl: 60_000 } }),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', {
        storage: memoryStorage(),
        limits: { fileSize: 2 * 1024 * 1024, files: 1 },
    })),
    __param(0, (0, common_1.UploadedFile)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], OnboardingController.prototype, "uploadPendingMasjidLogo", null);
exports.OnboardingController = OnboardingController = __decorate([
    (0, common_1.Controller)('api/v1/onboarding'),
    (0, common_1.UseGuards)(admin_session_guard_1.AdminSessionGuard),
    __param(2, (0, common_1.Optional)()),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService, notifications_service_1.NotificationsService, masjid_logo_service_1.MasjidLogoService])
], OnboardingController);
//# sourceMappingURL=onboarding.controller.js.map