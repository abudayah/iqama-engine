"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthModule = void 0;
const common_1 = require("@nestjs/common");
const prisma_module_1 = require("../prisma/prisma.module");
const auth_service_1 = require("./auth.service");
const auth_controller_1 = require("./auth.controller");
const admin_session_guard_1 = require("./admin-session.guard");
const roles_guard_1 = require("./roles.guard");
const partner_api_key_guard_1 = require("./partner-api-key.guard");
const permissions_guard_1 = require("./permissions.guard");
const google_auth_service_1 = require("./google-auth.service");
const turnstile_service_1 = require("./turnstile.service");
const mail_module_1 = require("../mail/mail.module");
let AuthModule = class AuthModule {
};
exports.AuthModule = AuthModule;
exports.AuthModule = AuthModule = __decorate([
    (0, common_1.Module)({
        imports: [prisma_module_1.PrismaModule, mail_module_1.MailModule],
        controllers: [auth_controller_1.AuthController],
        providers: [
            auth_service_1.AuthService,
            admin_session_guard_1.AdminSessionGuard,
            roles_guard_1.RolesGuard,
            partner_api_key_guard_1.PartnerApiKeyGuard,
            permissions_guard_1.PermissionsGuard,
            google_auth_service_1.GoogleAuthService,
            turnstile_service_1.TurnstileService,
        ],
        exports: [
            auth_service_1.AuthService,
            admin_session_guard_1.AdminSessionGuard,
            roles_guard_1.RolesGuard,
            partner_api_key_guard_1.PartnerApiKeyGuard,
            permissions_guard_1.PermissionsGuard,
            google_auth_service_1.GoogleAuthService,
            turnstile_service_1.TurnstileService,
        ],
    })
], AuthModule);
//# sourceMappingURL=auth.module.js.map