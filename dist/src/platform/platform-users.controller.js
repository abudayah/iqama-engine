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
exports.PlatformUsersController = void 0;
const common_1 = require("@nestjs/common");
const platform_service_1 = require("./platform.service");
const admin_session_guard_1 = require("../auth/admin-session.guard");
const roles_guard_1 = require("../auth/roles.guard");
const permissions_guard_1 = require("../auth/permissions.guard");
const roles_decorator_1 = require("../auth/roles.decorator");
const permissions_decorator_1 = require("../auth/permissions.decorator");
let PlatformUsersController = class PlatformUsersController {
    platform;
    constructor(platform) {
        this.platform = platform;
    }
    listAll() {
        return this.platform.listAllUsers();
    }
    deleteUser(userId, req) {
        return this.platform.deleteUser(userId, req.principal.actorId);
    }
};
exports.PlatformUsersController = PlatformUsersController;
__decorate([
    (0, common_1.Get)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], PlatformUsersController.prototype, "listAll", null);
__decorate([
    (0, common_1.Delete)(':userId'),
    __param(0, (0, common_1.Param)('userId', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], PlatformUsersController.prototype, "deleteUser", null);
exports.PlatformUsersController = PlatformUsersController = __decorate([
    (0, common_1.Controller)('api/v1/platform/users'),
    (0, common_1.UseGuards)(admin_session_guard_1.AdminSessionGuard, roles_guard_1.RolesGuard, permissions_guard_1.PermissionsGuard),
    (0, roles_decorator_1.Roles)('PLATFORM_ADMIN'),
    (0, permissions_decorator_1.Permissions)('platform:masjids:manage'),
    __metadata("design:paramtypes", [platform_service_1.PlatformService])
], PlatformUsersController);
//# sourceMappingURL=platform-users.controller.js.map