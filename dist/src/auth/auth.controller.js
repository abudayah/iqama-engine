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
exports.AuthController = void 0;
const common_1 = require("@nestjs/common");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const throttler_1 = require("@nestjs/throttler");
const auth_service_1 = require("./auth.service");
const google_auth_service_1 = require("./google-auth.service");
const turnstile_service_1 = require("./turnstile.service");
const admin_session_guard_1 = require("./admin-session.guard");
const auth_crypto_1 = require("./auth.crypto");
class LoginDto {
    email;
    password;
}
__decorate([
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], LoginDto.prototype, "email", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    (0, class_validator_1.MaxLength)(128),
    __metadata("design:type", String)
], LoginDto.prototype, "password", void 0);
class RegisterDto {
    displayName;
    email;
    password;
    turnstileToken;
}
__decorate([
    (0, class_transformer_1.Transform)(({ value }) => (typeof value === 'string' ? value.trim() : value)),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(2),
    (0, class_validator_1.MaxLength)(120),
    __metadata("design:type", String)
], RegisterDto.prototype, "displayName", void 0);
__decorate([
    (0, class_transformer_1.Transform)(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value),
    (0, class_validator_1.IsEmail)(),
    (0, class_validator_1.MaxLength)(254),
    __metadata("design:type", String)
], RegisterDto.prototype, "email", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(8),
    (0, class_validator_1.MaxLength)(128),
    __metadata("design:type", String)
], RegisterDto.prototype, "password", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], RegisterDto.prototype, "turnstileToken", void 0);
class VerifyEmailDto {
    code;
    email;
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^\d{6}$/, { message: 'code must be a 6-digit number' }),
    __metadata("design:type", String)
], VerifyEmailDto.prototype, "code", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], VerifyEmailDto.prototype, "email", void 0);
class ResendVerificationDto {
    email;
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Transform)(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], ResendVerificationDto.prototype, "email", void 0);
class GoogleLoginDto {
    idToken;
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(20),
    __metadata("design:type", String)
], GoogleLoginDto.prototype, "idToken", void 0);
let AuthController = class AuthController {
    auth;
    googleAuth;
    turnstile;
    constructor(auth, googleAuth, turnstile) {
        this.auth = auth;
        this.googleAuth = googleAuth;
        this.turnstile = turnstile;
    }
    async register(dto, req, res) {
        await this.turnstile?.verify(dto.turnstileToken, req.ip);
        const result = await this.auth.register(dto.displayName, dto.email, dto.password);
        const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
        res.setHeader('Set-Cookie', [
            `iqama_session=${encodeURIComponent(result.token)}; Path=/api/v1; HttpOnly; SameSite=Strict; Max-Age=604800${secure}`,
            `iqama_csrf=${encodeURIComponent(result.csrf)}; Path=/; SameSite=Strict; Max-Age=604800${secure}`,
        ]);
        return {
            account: result.account,
            expiresAt: result.expiresAt,
            onboardingRequired: result.onboardingRequired,
            emailVerificationRequired: result.emailVerificationRequired,
        };
    }
    async verifyEmail(dto, req) {
        const token = (0, auth_crypto_1.parseCookie)(req.headers.cookie, 'iqama_session');
        const session = token ? await this.auth.authenticateSession(token) : null;
        return this.auth.verifyEmail(dto.code, {
            actorId: session?.actorId,
            email: dto.email,
        });
    }
    async resendVerification(dto, req) {
        const token = (0, auth_crypto_1.parseCookie)(req.headers.cookie, 'iqama_session');
        const session = token ? await this.auth.authenticateSession(token) : null;
        return this.auth.resendVerification({
            actorId: session?.actorId,
            email: dto.email,
        });
    }
    async login(dto, res) {
        const result = await this.auth.login(dto.email, dto.password);
        const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
        res.setHeader('Set-Cookie', [
            `iqama_session=${encodeURIComponent(result.token)}; Path=/api/v1; HttpOnly; SameSite=Strict; Max-Age=604800${secure}`,
            `iqama_csrf=${encodeURIComponent(result.csrf)}; Path=/; SameSite=Strict; Max-Age=604800${secure}`,
        ]);
        return { account: result.account, expiresAt: result.expiresAt };
    }
    async google(dto, res) {
        const result = await this.googleAuth.signIn(dto.idToken);
        const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
        res.setHeader('Set-Cookie', [
            `iqama_session=${encodeURIComponent(result.token)}; Path=/api/v1; HttpOnly; SameSite=Strict; Max-Age=604800${secure}`,
            `iqama_csrf=${encodeURIComponent(result.csrf)}; Path=/; SameSite=Strict; Max-Age=604800${secure}`,
        ]);
        return {
            account: result.account,
            expiresAt: result.expiresAt,
            onboardingRequired: result.onboardingRequired,
        };
    }
    async logout(req, res) {
        const token = (0, auth_crypto_1.parseCookie)(req.headers.cookie, 'iqama_session');
        if (token)
            await this.auth.logout(token);
        const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
        res.setHeader('Set-Cookie', [
            `iqama_session=; Path=/api/v1; HttpOnly; SameSite=Strict; Max-Age=0${secure}`,
            `iqama_csrf=; Path=/; SameSite=Strict; Max-Age=0${secure}`,
            `iqama_csrf=; Path=/api/v1; SameSite=Strict; Max-Age=0${secure}`,
        ]);
    }
    me(req) {
        if (!req.principal)
            throw new common_1.UnauthorizedException();
        return req.principal;
    }
};
exports.AuthController = AuthController;
__decorate([
    (0, common_1.Post)('register'),
    (0, throttler_1.Throttle)({ default: { limit: 5, ttl: 3_600_000 } }),
    (0, common_1.HttpCode)(common_1.HttpStatus.CREATED),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [RegisterDto, Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "register", null);
__decorate([
    (0, common_1.Post)('verify-email'),
    (0, throttler_1.Throttle)({ default: { limit: 10, ttl: 900_000 } }),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [VerifyEmailDto, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "verifyEmail", null);
__decorate([
    (0, common_1.Post)('resend-verification'),
    (0, throttler_1.Throttle)({ default: { limit: 3, ttl: 900_000 } }),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [ResendVerificationDto, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "resendVerification", null);
__decorate([
    (0, common_1.Post)('login'),
    (0, throttler_1.Throttle)({ default: { limit: 5, ttl: 60_000 } }),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [LoginDto, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "login", null);
__decorate([
    (0, common_1.Post)('google'),
    (0, throttler_1.Throttle)({ default: { limit: 10, ttl: 60_000 } }),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [GoogleLoginDto, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "google", null);
__decorate([
    (0, common_1.Post)('logout'),
    (0, common_1.UseGuards)(admin_session_guard_1.AdminSessionGuard),
    (0, common_1.HttpCode)(common_1.HttpStatus.NO_CONTENT),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "logout", null);
__decorate([
    (0, common_1.Get)('me'),
    (0, common_1.UseGuards)(admin_session_guard_1.AdminSessionGuard),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "me", null);
exports.AuthController = AuthController = __decorate([
    (0, common_1.Controller)('api/v1/auth'),
    __param(2, (0, common_1.Optional)()),
    __metadata("design:paramtypes", [auth_service_1.AuthService, google_auth_service_1.GoogleAuthService, turnstile_service_1.TurnstileService])
], AuthController);
//# sourceMappingURL=auth.controller.js.map