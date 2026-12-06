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
exports.PartnerCredentialsController = void 0;
const class_validator_1 = require("class-validator");
const common_1 = require("@nestjs/common");
const admin_session_guard_1 = require("../auth/admin-session.guard");
const permissions_guard_1 = require("../auth/permissions.guard");
const permissions_decorator_1 = require("../auth/permissions.decorator");
const platform_service_1 = require("./platform.service");
class CreatePartnerCredentialDto {
    name;
    scopes;
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(2),
    __metadata("design:type", String)
], CreatePartnerCredentialDto.prototype, "name", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayNotEmpty)(),
    (0, class_validator_1.IsIn)(['schedule:read', 'hijri:read'], { each: true }),
    __metadata("design:type", Array)
], CreatePartnerCredentialDto.prototype, "scopes", void 0);
let PartnerCredentialsController = class PartnerCredentialsController {
    platform;
    constructor(platform) {
        this.platform = platform;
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
        return this.platform.listCredentials(this.tenant(req, headerId));
    }
    create(dto, req, headerId) {
        return this.platform.createCredential(this.tenant(req, headerId), dto.name, dto.scopes ?? ['schedule:read', 'hijri:read'], req.principal.actorId, req.principal.role);
    }
    revoke(id, req, headerId) {
        return this.platform.revokeCredential(id, req.principal.actorId, this.tenant(req, headerId), req.principal.role);
    }
};
exports.PartnerCredentialsController = PartnerCredentialsController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Headers)('x-masjid-id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], PartnerCredentialsController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Headers)('x-masjid-id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [CreatePartnerCredentialDto, Object, String]),
    __metadata("design:returntype", void 0)
], PartnerCredentialsController.prototype, "create", null);
__decorate([
    (0, common_1.Post)(':id/revoke'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Headers)('x-masjid-id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object, String]),
    __metadata("design:returntype", void 0)
], PartnerCredentialsController.prototype, "revoke", null);
exports.PartnerCredentialsController = PartnerCredentialsController = __decorate([
    (0, common_1.Controller)('api/v1/partner/admin/api-credentials'),
    (0, common_1.UseGuards)(admin_session_guard_1.AdminSessionGuard, permissions_guard_1.PermissionsGuard),
    (0, permissions_decorator_1.Permissions)('masjid:apikeys:manage'),
    __metadata("design:paramtypes", [platform_service_1.PlatformService])
], PartnerCredentialsController);
//# sourceMappingURL=partner-credentials.controller.js.map