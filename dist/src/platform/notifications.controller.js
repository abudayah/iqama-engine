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
exports.NotificationsController = exports.PlatformMasjidOnboardingRequestsController = exports.MasjidOnboardingRequestsController = void 0;
const common_1 = require("@nestjs/common");
const throttler_1 = require("@nestjs/throttler");
const class_validator_1 = require("class-validator");
const admin_session_guard_1 = require("../auth/admin-session.guard");
const roles_guard_1 = require("../auth/roles.guard");
const permissions_guard_1 = require("../auth/permissions.guard");
const roles_decorator_1 = require("../auth/roles.decorator");
const permissions_decorator_1 = require("../auth/permissions.decorator");
const prisma_service_1 = require("../prisma/prisma.service");
const notifications_service_1 = require("./notifications.service");
class CreateMasjidRequestDto {
    masjidName;
    address;
    adminEmail;
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(2),
    (0, class_validator_1.MaxLength)(120),
    __metadata("design:type", String)
], CreateMasjidRequestDto.prototype, "masjidName", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(5),
    (0, class_validator_1.MaxLength)(300),
    __metadata("design:type", String)
], CreateMasjidRequestDto.prototype, "address", void 0);
__decorate([
    (0, class_validator_1.IsEmail)(),
    (0, class_validator_1.MaxLength)(254),
    __metadata("design:type", String)
], CreateMasjidRequestDto.prototype, "adminEmail", void 0);
class ReviewMasjidRequestDto {
    reviewNote;
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(2),
    (0, class_validator_1.MaxLength)(1000),
    __metadata("design:type", String)
], ReviewMasjidRequestDto.prototype, "reviewNote", void 0);
let MasjidOnboardingRequestsController = class MasjidOnboardingRequestsController {
    prisma;
    notifications;
    constructor(prisma, notifications) {
        this.prisma = prisma;
        this.notifications = notifications;
    }
    async create(dto) {
        const adminEmail = dto.adminEmail.trim().toLowerCase();
        const existing = await this.prisma.masjidOnboardingRequest.findFirst({
            where: { adminEmail, status: 'PENDING' },
            select: { id: true, status: true, createdAt: true },
        });
        if (existing) {
            return existing;
        }
        const request = await this.prisma.masjidOnboardingRequest.create({
            data: {
                masjidName: dto.masjidName.trim(),
                address: dto.address.trim(),
                adminEmail,
            },
            select: { id: true, masjidName: true, status: true, createdAt: true },
        });
        await this.notifications.notifyPlatformAdmins('MASJID_ONBOARDING_REQUEST', 'New masjid onboarding request', `${request.masjidName} requested to join Iqama.`, '/admin/platform?tab=onboarding');
        return {
            id: request.id,
            status: request.status,
            createdAt: request.createdAt,
        };
    }
};
exports.MasjidOnboardingRequestsController = MasjidOnboardingRequestsController;
__decorate([
    (0, common_1.Post)(),
    (0, throttler_1.Throttle)({ public: { limit: 5, ttl: 300_000 } }),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [CreateMasjidRequestDto]),
    __metadata("design:returntype", Promise)
], MasjidOnboardingRequestsController.prototype, "create", null);
exports.MasjidOnboardingRequestsController = MasjidOnboardingRequestsController = __decorate([
    (0, common_1.Controller)('api/v1/masjid-onboarding-requests'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService, notifications_service_1.NotificationsService])
], MasjidOnboardingRequestsController);
let PlatformMasjidOnboardingRequestsController = class PlatformMasjidOnboardingRequestsController {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    list() {
        return this.prisma.masjidOnboardingRequest.findMany({
            orderBy: { createdAt: 'desc' },
        });
    }
    async review(id, dto, req) {
        const request = await this.prisma.masjidOnboardingRequest.findUnique({
            where: { id },
        });
        if (!request) {
            throw new common_1.NotFoundException('Onboarding request not found');
        }
        const reviewNote = dto.reviewNote.trim();
        const updated = await this.prisma.masjidOnboardingRequest.update({
            where: { id },
            data: {
                status: 'REVIEWED',
                reviewNote,
                reviewedBy: req.principal.actorId,
                reviewedAt: new Date(),
            },
        });
        await this.prisma.auditLog.create({
            data: {
                actorId: req.principal.actorId,
                actorRole: req.principal.role,
                masjidId: null,
                action: 'MASJID_ONBOARDING_REQUEST_REVIEWED',
                resourceType: 'MasjidOnboardingRequest',
                resourceId: String(id),
                beforeJson: JSON.stringify({ status: request.status }),
                afterJson: JSON.stringify({ status: updated.status, reviewNote }),
            },
        });
        return updated;
    }
};
exports.PlatformMasjidOnboardingRequestsController = PlatformMasjidOnboardingRequestsController;
__decorate([
    (0, common_1.Get)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], PlatformMasjidOnboardingRequestsController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(':id/review'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, ReviewMasjidRequestDto, Object]),
    __metadata("design:returntype", Promise)
], PlatformMasjidOnboardingRequestsController.prototype, "review", null);
exports.PlatformMasjidOnboardingRequestsController = PlatformMasjidOnboardingRequestsController = __decorate([
    (0, common_1.Controller)('api/v1/platform/masjid-onboarding-requests'),
    (0, common_1.UseGuards)(admin_session_guard_1.AdminSessionGuard, roles_guard_1.RolesGuard, permissions_guard_1.PermissionsGuard),
    (0, roles_decorator_1.Roles)('PLATFORM_ADMIN'),
    (0, permissions_decorator_1.Permissions)('platform:masjids:manage'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], PlatformMasjidOnboardingRequestsController);
let NotificationsController = class NotificationsController {
    notifications;
    constructor(notifications) {
        this.notifications = notifications;
    }
    list(req) {
        return this.notifications.list(req.principal.actorId);
    }
    unreadCount(req) {
        return this.notifications.unreadCount(req.principal.actorId);
    }
    markRead(req, id) {
        return this.notifications.markRead(req.principal.actorId, id);
    }
    markAllRead(req) {
        return this.notifications.markAllRead(req.principal.actorId);
    }
};
exports.NotificationsController = NotificationsController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], NotificationsController.prototype, "list", null);
__decorate([
    (0, common_1.Get)('unread-count'),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], NotificationsController.prototype, "unreadCount", null);
__decorate([
    (0, common_1.Patch)(':id/read'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Number]),
    __metadata("design:returntype", void 0)
], NotificationsController.prototype, "markRead", null);
__decorate([
    (0, common_1.Post)('read-all'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], NotificationsController.prototype, "markAllRead", null);
exports.NotificationsController = NotificationsController = __decorate([
    (0, common_1.Controller)('api/v1/notifications'),
    (0, common_1.UseGuards)(admin_session_guard_1.AdminSessionGuard),
    __metadata("design:paramtypes", [notifications_service_1.NotificationsService])
], NotificationsController);
//# sourceMappingURL=notifications.controller.js.map