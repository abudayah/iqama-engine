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
exports.PlatformAccessRequestsController = void 0;
const common_1 = require("@nestjs/common");
const class_validator_1 = require("class-validator");
const admin_session_guard_1 = require("../auth/admin-session.guard");
const roles_guard_1 = require("../auth/roles.guard");
const permissions_guard_1 = require("../auth/permissions.guard");
const roles_decorator_1 = require("../auth/roles.decorator");
const permissions_decorator_1 = require("../auth/permissions.decorator");
const platform_service_1 = require("./platform.service");
class ApproveAccessRequestDto {
    masjidId;
    role;
    reviewNote;
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], ApproveAccessRequestDto.prototype, "masjidId", void 0);
__decorate([
    (0, class_validator_1.IsIn)(['PLATFORM_ADMIN', 'MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR']),
    __metadata("design:type", String)
], ApproveAccessRequestDto.prototype, "role", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(300),
    __metadata("design:type", String)
], ApproveAccessRequestDto.prototype, "reviewNote", void 0);
class RejectAccessRequestDto {
    reviewNote;
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(300),
    __metadata("design:type", String)
], RejectAccessRequestDto.prototype, "reviewNote", void 0);
const ALLOWED_STATUSES = new Set(['PENDING', 'APPROVED', 'REJECTED']);
let PlatformAccessRequestsController = class PlatformAccessRequestsController {
    platform;
    constructor(platform) {
        this.platform = platform;
    }
    list(status) {
        if (status && !ALLOWED_STATUSES.has(status)) {
            throw new common_1.BadRequestException('status must be PENDING, APPROVED, or REJECTED');
        }
        return this.platform.listAccessRequests(status);
    }
    approve(id, dto, req) {
        return this.platform.approveAccessRequest(id, dto, req.principal.actorId);
    }
    reject(id, dto, req) {
        return this.platform.rejectAccessRequest(id, dto, req.principal.actorId);
    }
};
exports.PlatformAccessRequestsController = PlatformAccessRequestsController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Query)('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], PlatformAccessRequestsController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(':id/approve'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, ApproveAccessRequestDto, Object]),
    __metadata("design:returntype", void 0)
], PlatformAccessRequestsController.prototype, "approve", null);
__decorate([
    (0, common_1.Post)(':id/reject'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, RejectAccessRequestDto, Object]),
    __metadata("design:returntype", void 0)
], PlatformAccessRequestsController.prototype, "reject", null);
exports.PlatformAccessRequestsController = PlatformAccessRequestsController = __decorate([
    (0, common_1.Controller)('api/v1/platform/access-requests'),
    (0, common_1.UseGuards)(admin_session_guard_1.AdminSessionGuard, roles_guard_1.RolesGuard, permissions_guard_1.PermissionsGuard),
    (0, roles_decorator_1.Roles)('PLATFORM_ADMIN'),
    (0, permissions_decorator_1.Permissions)('platform:masjids:manage'),
    __metadata("design:paramtypes", [platform_service_1.PlatformService])
], PlatformAccessRequestsController);
//# sourceMappingURL=platform-access-requests.controller.js.map