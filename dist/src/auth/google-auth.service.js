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
exports.GoogleAuthService = void 0;
const common_1 = require("@nestjs/common");
const crypto_1 = require("crypto");
const prisma_service_1 = require("../prisma/prisma.service");
const auth_service_1 = require("./auth.service");
let cachedKeys;
let GoogleAuthService = class GoogleAuthService {
    prisma;
    auth;
    constructor(prisma, auth) {
        this.prisma = prisma;
        this.auth = auth;
    }
    onModuleInit() {
        if (process.env.ALLOW_GOOGLE_SIGNUP === 'true' &&
            !process.env.GOOGLE_CLIENT_ID) {
            throw new Error('GOOGLE_CLIENT_ID is required when Google sign-up is enabled');
        }
    }
    async googleKeys() {
        if (cachedKeys && cachedKeys.expiresAt > Date.now())
            return cachedKeys.keys;
        const response = await fetch('https://www.googleapis.com/oauth2/v3/certs');
        if (!response.ok)
            throw new common_1.UnauthorizedException('Google token verification unavailable');
        const body = (await response.json());
        const keys = Object.fromEntries(body.keys.filter((key) => key.kid).map((key) => [key.kid, key]));
        const cacheControl = response.headers.get('cache-control') ?? '';
        const maxAge = Number(cacheControl.match(/max-age=(\d+)/)?.[1] ?? 300);
        cachedKeys = {
            keys,
            expiresAt: Date.now() + Math.min(maxAge, 3600) * 1000,
        };
        return keys;
    }
    async verifyIdToken(idToken) {
        const clientId = process.env.GOOGLE_CLIENT_ID;
        if (!clientId)
            throw new common_1.ForbiddenException('Google sign-in is not configured');
        const parts = idToken.split('.');
        if (parts.length !== 3)
            throw new common_1.UnauthorizedException('Invalid Google credential');
        let header;
        let claims;
        let signature;
        try {
            header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
            claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
            signature = Buffer.from(parts[2], 'base64url');
        }
        catch {
            throw new common_1.UnauthorizedException('Invalid Google credential');
        }
        if (header.alg !== 'RS256' || !header.kid)
            throw new common_1.UnauthorizedException('Unsupported Google token');
        if (!(await this.googleKeys())[header.kid]) {
            cachedKeys = undefined;
            const refreshed = (await this.googleKeys())[header.kid];
            if (!refreshed)
                throw new common_1.UnauthorizedException('Unknown Google signing key');
        }
        const key = (await this.googleKeys())[header.kid];
        if (!key)
            throw new common_1.UnauthorizedException('Unknown Google signing key');
        const validSignature = (0, crypto_1.verify)('RSA-SHA256', Buffer.from(parts[0] + '.' + parts[1]), (0, crypto_1.createPublicKey)({ key, format: 'jwk' }), signature);
        const now = Math.floor(Date.now() / 1000);
        if (!validSignature ||
            claims.aud !== clientId ||
            !['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss) ||
            !claims.sub ||
            !claims.email ||
            !(claims.email_verified === true || claims.email_verified === 'true') ||
            !Number.isFinite(claims.exp) ||
            claims.exp <= now ||
            !Number.isFinite(claims.iat) ||
            claims.iat > now + 60)
            throw new common_1.UnauthorizedException('Google credential is invalid or expired');
        return claims;
    }
    async signIn(idToken) {
        const claims = await this.verifyIdToken(idToken);
        const identity = await this.prisma.authIdentity.findUnique({
            where: {
                provider_providerUserId: {
                    provider: 'google',
                    providerUserId: claims.sub,
                },
            },
        });
        if (identity)
            return this.auth.createSessionForAccount(identity.adminAccountId);
        const email = claims.email.trim().toLowerCase();
        const existing = await this.prisma.adminAccount.findUnique({
            where: { email },
        });
        if (existing) {
            if (!existing.isActive)
                throw new common_1.UnauthorizedException('Account is inactive');
            await this.prisma.$transaction([
                this.prisma.authIdentity.create({
                    data: {
                        adminAccountId: existing.id,
                        provider: 'google',
                        providerUserId: claims.sub,
                        email,
                    },
                }),
                this.prisma.auditLog.create({
                    data: {
                        actorId: existing.id,
                        actorRole: existing.role,
                        masjidId: existing.masjidId,
                        action: 'AUTH_GOOGLE_LINKED',
                        resourceType: 'AuthIdentity',
                        afterJson: JSON.stringify({ provider: 'google', email }),
                    },
                }),
            ]);
            return this.auth.createSessionForAccount(existing.id);
        }
        if (process.env.ALLOW_GOOGLE_SIGNUP !== 'true') {
            throw new common_1.ForbiddenException('Google sign-up is disabled');
        }
        const base = email
            .split('@')[0]
            .toLowerCase()
            .replace(/[^a-z0-9._-]/g, '')
            .slice(0, 48) || 'user';
        const username = `${base}-${cryptoRandomSuffix()}`;
        const account = await this.prisma.adminAccount.create({
            data: {
                username,
                email,
                displayName: claims.name?.slice(0, 120),
                avatarUrl: claims.picture,
                role: 'PENDING_USER',
                passwordHash: null,
                identities: {
                    create: { provider: 'google', providerUserId: claims.sub, email },
                },
            },
        });
        return this.auth.createSessionForAccount(account.id);
    }
};
exports.GoogleAuthService = GoogleAuthService;
exports.GoogleAuthService = GoogleAuthService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService, auth_service_1.AuthService])
], GoogleAuthService);
function cryptoRandomSuffix() {
    return (0, crypto_1.randomBytes)(5).toString('hex');
}
//# sourceMappingURL=google-auth.service.js.map