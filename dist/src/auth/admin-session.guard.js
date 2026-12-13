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
exports.AdminSessionGuard = void 0;
const common_1 = require("@nestjs/common");
const auth_service_1 = require("./auth.service");
const auth_crypto_1 = require("./auth.crypto");
let AdminSessionGuard = class AdminSessionGuard {
    auth;
    constructor(auth) {
        this.auth = auth;
    }
    async canActivate(context) {
        const req = context.switchToHttp().getRequest();
        const token = (0, auth_crypto_1.parseCookie)(req.headers.cookie, 'iqama_session');
        if (!token)
            throw new common_1.UnauthorizedException('Admin session required');
        const session = await this.auth.authenticateSession(token);
        if (!session) {
            throw new common_1.UnauthorizedException('Admin session expired or invalid');
        }
        if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
            const csrf = req.headers['x-csrf-token'];
            if (!csrf ||
                typeof csrf !== 'string' ||
                !(0, auth_crypto_1.safeEqualHex)(session.csrfHash, (0, auth_crypto_1.sha256)(csrf))) {
                throw new common_1.ForbiddenException('CSRF validation failed');
            }
        }
        req.principal = {
            actorId: session.actorId,
            email: session.email,
            displayName: session.displayName,
            avatarUrl: session.avatarUrl,
            role: session.role,
            masjidId: session.masjidId,
            masjidStatus: session.masjidStatus,
            emailVerified: session.emailVerified,
            authType: session.authType,
            scopes: session.scopes,
            permissions: session.permissions,
        };
        return true;
    }
};
exports.AdminSessionGuard = AdminSessionGuard;
exports.AdminSessionGuard = AdminSessionGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [auth_service_1.AuthService])
], AdminSessionGuard);
//# sourceMappingURL=admin-session.guard.js.map