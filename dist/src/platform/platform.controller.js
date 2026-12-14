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
exports.PlatformController = void 0;
const common_1 = require("@nestjs/common");
const class_validator_1 = require("class-validator");
const admin_session_guard_1 = require("../auth/admin-session.guard");
const roles_guard_1 = require("../auth/roles.guard");
const permissions_guard_1 = require("../auth/permissions.guard");
const permissions_decorator_1 = require("../auth/permissions.decorator");
const roles_decorator_1 = require("../auth/roles.decorator");
const common_2 = require("@nestjs/common");
const platform_service_1 = require("./platform.service");
const notifications_service_1 = require("./notifications.service");
class ProvisionMasjidDto {
    name;
    slug;
    address;
    websiteUrl;
    latitude;
    longitude;
    timezone;
    themeColor;
    adminEmail;
    adminPassword;
    apiKeyName;
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(2),
    __metadata("design:type", String)
], ProvisionMasjidDto.prototype, "name", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    __metadata("design:type", String)
], ProvisionMasjidDto.prototype, "slug", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], ProvisionMasjidDto.prototype, "address", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== null),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(500),
    __metadata("design:type", Object)
], ProvisionMasjidDto.prototype, "websiteUrl", void 0);
__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(-90),
    (0, class_validator_1.Max)(90),
    __metadata("design:type", Number)
], ProvisionMasjidDto.prototype, "latitude", void 0);
__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(-180),
    (0, class_validator_1.Max)(180),
    __metadata("design:type", Number)
], ProvisionMasjidDto.prototype, "longitude", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], ProvisionMasjidDto.prototype, "timezone", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^#[0-9a-fA-F]{6}$/, {
        message: 'themeColor must be a 6-digit hex color (e.g. #465fff)',
    }),
    __metadata("design:type", String)
], ProvisionMasjidDto.prototype, "themeColor", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== '' && v !== null),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], ProvisionMasjidDto.prototype, "adminEmail", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== '' && v !== null),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(11),
    (0, class_validator_1.MaxLength)(128),
    __metadata("design:type", String)
], ProvisionMasjidDto.prototype, "adminPassword", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], ProvisionMasjidDto.prototype, "apiKeyName", void 0);
class CreateAdminDto {
    email;
    password;
    role;
}
__decorate([
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], CreateAdminDto.prototype, "email", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(11),
    (0, class_validator_1.MaxLength)(128),
    __metadata("design:type", String)
], CreateAdminDto.prototype, "password", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR']),
    __metadata("design:type", String)
], CreateAdminDto.prototype, "role", void 0);
class CreateCredentialDto {
    name;
    scopes;
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(2),
    __metadata("design:type", String)
], CreateCredentialDto.prototype, "name", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayNotEmpty)(),
    (0, class_validator_1.IsIn)(['schedule:read', 'hijri:read'], { each: true }),
    __metadata("design:type", Array)
], CreateCredentialDto.prototype, "scopes", void 0);
class UpdateAdminDto {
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
], UpdateAdminDto.prototype, "password", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateAdminDto.prototype, "isActive", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR']),
    __metadata("design:type", String)
], UpdateAdminDto.prototype, "role", void 0);
class UpdateMasjidDto {
    name;
    address;
    websiteUrl;
    latitude;
    longitude;
    timezone;
    themeColor;
    isActive;
    status;
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(2),
    __metadata("design:type", String)
], UpdateMasjidDto.prototype, "name", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateMasjidDto.prototype, "address", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== null),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(500),
    __metadata("design:type", Object)
], UpdateMasjidDto.prototype, "websiteUrl", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(-90),
    (0, class_validator_1.Max)(90),
    __metadata("design:type", Number)
], UpdateMasjidDto.prototype, "latitude", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(-180),
    (0, class_validator_1.Max)(180),
    __metadata("design:type", Number)
], UpdateMasjidDto.prototype, "longitude", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UpdateMasjidDto.prototype, "timezone", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^#[0-9a-fA-F]{6}$/, {
        message: 'themeColor must be a 6-digit hex color (e.g. #465fff)',
    }),
    __metadata("design:type", String)
], UpdateMasjidDto.prototype, "themeColor", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateMasjidDto.prototype, "isActive", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['ACTIVE', 'PENDING_APPROVAL', 'SUSPENDED']),
    __metadata("design:type", String)
], UpdateMasjidDto.prototype, "status", void 0);
let PlatformController = class PlatformController {
    platform;
    notifications;
    constructor(platform, notifications) {
        this.platform = platform;
        this.notifications = notifications;
    }
    provision(dto, req) {
        return this.platform.provision(dto, req.principal.actorId);
    }
    list() {
        return this.platform.list();
    }
    update(id, dto, req) {
        return this.platform.update(id, dto, req.principal.actorId);
    }
    deleteMasjid(id, req) {
        return this.platform.deleteMasjid(id, req.principal.actorId);
    }
    deleteMasjidAdmin(id, adminId, req) {
        return this.platform.deleteUser(adminId, req.principal.actorId, id);
    }
    listAdmins(id) {
        return this.platform.listAdmins(id);
    }
    updateAdmin(id, adminId, dto, req) {
        return this.platform.updateAdmin(id, adminId, req.principal.actorId, dto);
    }
    async createAdmin(id, dto, req) {
        const created = await this.platform.createAdmin(id, dto.email, dto.password, req.principal.actorId, dto.role ?? 'MASJID_ADMIN');
        await this.notifications.notifyMasjidTeam(id, req.principal.actorId, String(created.email ?? dto.email));
        return created;
    }
    listCredentials(id) {
        return this.platform.listCredentials(id);
    }
    createCredential(id, dto, req) {
        return this.platform.createCredential(id, dto.name, dto.scopes ?? ['schedule:read', 'hijri:read'], req.principal.actorId);
    }
    revokeCredential(id, credentialId, req) {
        return this.platform.revokeCredential(credentialId, req.principal.actorId, id);
    }
};
exports.PlatformController = PlatformController;
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_2.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [ProvisionMasjidDto, Object]),
    __metadata("design:returntype", void 0)
], PlatformController.prototype, "provision", null);
__decorate([
    (0, common_1.Get)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], PlatformController.prototype, "list", null);
__decorate([
    (0, common_1.Patch)(':id'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_2.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, UpdateMasjidDto, Object]),
    __metadata("design:returntype", void 0)
], PlatformController.prototype, "update", null);
__decorate([
    (0, common_1.Delete)(':id'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_2.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], PlatformController.prototype, "deleteMasjid", null);
__decorate([
    (0, common_1.Delete)(':id/admins/:adminId'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Param)('adminId', common_1.ParseIntPipe)),
    __param(2, (0, common_2.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Number, Object]),
    __metadata("design:returntype", void 0)
], PlatformController.prototype, "deleteMasjidAdmin", null);
__decorate([
    (0, common_1.Get)(':id/admins'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", void 0)
], PlatformController.prototype, "listAdmins", null);
__decorate([
    (0, common_1.Patch)(':id/admins/:adminId'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Param)('adminId', common_1.ParseIntPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, common_2.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Number, UpdateAdminDto, Object]),
    __metadata("design:returntype", void 0)
], PlatformController.prototype, "updateAdmin", null);
__decorate([
    (0, common_1.Post)(':id/admins'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_2.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, CreateAdminDto, Object]),
    __metadata("design:returntype", Promise)
], PlatformController.prototype, "createAdmin", null);
__decorate([
    (0, common_1.Get)(':id/api-credentials'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", void 0)
], PlatformController.prototype, "listCredentials", null);
__decorate([
    (0, common_1.Post)(':id/api-credentials'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_2.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, CreateCredentialDto, Object]),
    __metadata("design:returntype", void 0)
], PlatformController.prototype, "createCredential", null);
__decorate([
    (0, common_1.Post)(':id/api-credentials/:credentialId/revoke'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Param)('credentialId', common_1.ParseIntPipe)),
    __param(2, (0, common_2.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Number, Object]),
    __metadata("design:returntype", void 0)
], PlatformController.prototype, "revokeCredential", null);
exports.PlatformController = PlatformController = __decorate([
    (0, common_1.Controller)('api/v1/platform/masjids'),
    (0, common_1.UseGuards)(admin_session_guard_1.AdminSessionGuard, roles_guard_1.RolesGuard, permissions_guard_1.PermissionsGuard),
    (0, roles_decorator_1.Roles)('PLATFORM_ADMIN'),
    (0, permissions_decorator_1.Permissions)('platform:masjids:manage'),
    __metadata("design:paramtypes", [platform_service_1.PlatformService, notifications_service_1.NotificationsService])
], PlatformController);
//# sourceMappingURL=platform.controller.js.map