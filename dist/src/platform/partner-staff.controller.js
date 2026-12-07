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
exports.PartnerStaffController = void 0;
const common_1 = require("@nestjs/common");
const class_validator_1 = require("class-validator");
const admin_session_guard_1 = require("../auth/admin-session.guard");
const permissions_guard_1 = require("../auth/permissions.guard");
const permissions_decorator_1 = require("../auth/permissions.decorator");
const platform_service_1 = require("./platform.service");
const notifications_service_1 = require("./notifications.service");
class CreateStaffDto {
    email;
    password;
    role;
}
__decorate([
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], CreateStaffDto.prototype, "email", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(11),
    (0, class_validator_1.MaxLength)(128),
    __metadata("design:type", String)
], CreateStaffDto.prototype, "password", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR']),
    __metadata("design:type", String)
], CreateStaffDto.prototype, "role", void 0);
class UpdateStaffDto {
    password;
    isActive;
    role;
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(11),
    (0, class_validator_1.MaxLength)(128),
    __metadata("design:type", String)
], UpdateStaffDto.prototype, "password", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateStaffDto.prototype, "isActive", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR']),
    __metadata("design:type", String)
], UpdateStaffDto.prototype, "role", void 0);
let PartnerStaffController = class PartnerStaffController {
    platform;
    notifications;
    constructor(platform, notifications) {
        this.platform = platform;
        this.notifications = notifications;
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
    list(req, headerId) {
        return this.platform.listAdmins(this.tenant(req, headerId));
    }
    async create(dto, req, headerId) {
        const masjidId = this.tenant(req, headerId);
        const created = await this.platform.createAdmin(masjidId, dto.email, dto.password, req.principal.actorId, dto.role ?? 'MASJID_ADMIN', req.principal.role);
        await this.notifications.notifyMasjidTeam(masjidId, req.principal.actorId, String(created.email ?? dto.email));
        return created;
    }
    update(adminId, dto, req, headerId) {
        return this.platform.updateAdmin(this.tenant(req, headerId), adminId, req.principal.actorId, dto, req.principal.role);
    }
};
exports.PartnerStaffController = PartnerStaffController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Headers)('x-masjid-id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], PartnerStaffController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Headers)('x-masjid-id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [CreateStaffDto, Object, String]),
    __metadata("design:returntype", Promise)
], PartnerStaffController.prototype, "create", null);
__decorate([
    (0, common_1.Patch)(':adminId'),
    __param(0, (0, common_1.Param)('adminId', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __param(3, (0, common_1.Headers)('x-masjid-id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, UpdateStaffDto, Object, String]),
    __metadata("design:returntype", void 0)
], PartnerStaffController.prototype, "update", null);
exports.PartnerStaffController = PartnerStaffController = __decorate([
    (0, common_1.Controller)('api/v1/partner/admin/staff'),
    (0, common_1.UseGuards)(admin_session_guard_1.AdminSessionGuard, permissions_guard_1.PermissionsGuard),
    (0, permissions_decorator_1.Permissions)('masjid:staff:manage'),
    __metadata("design:paramtypes", [platform_service_1.PlatformService, notifications_service_1.NotificationsService])
], PartnerStaffController);
//# sourceMappingURL=partner-staff.controller.js.map