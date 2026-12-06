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
exports.AuthService = void 0;
const common_1 = require("@nestjs/common");
const crypto_1 = require("crypto");
const prisma_service_1 = require("../prisma/prisma.service");
const auth_crypto_1 = require("./auth.crypto");
const permissions_1 = require("./permissions");
const SESSION_DAYS = 7;
const MASJID_ROLES = new Set([
    'MASJID_OWNER',
    'MASJID_ADMIN',
    'MASJID_EDITOR',
]);
function isMasjidBlockedForAccount(role, masjid) {
    if (MASJID_ROLES.has(role) && !masjid)
        return true;
    if (!masjid)
        return false;
    return !masjid.isActive || masjid.status === 'SUSPENDED';
}
let AuthService = class AuthService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async issueSession(account) {
        const token = (0, crypto_1.randomBytes)(32).toString('base64url');
        const csrf = (0, crypto_1.randomBytes)(24).toString('base64url');
        const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
        await this.prisma.$transaction([
            this.prisma.adminSession.create({
                data: {
                    adminId: account.id,
                    tokenHash: (0, auth_crypto_1.sha256)(token),
                    csrfHash: (0, auth_crypto_1.sha256)(csrf),
                    expiresAt,
                },
            }),
            this.prisma.adminAccount.update({
                where: { id: account.id },
                data: { lastLoginAt: new Date() },
            }),
        ]);
        return {
            token,
            csrf,
            expiresAt,
            account: {
                id: account.id,
                username: account.username,
                email: account.email ?? null,
                displayName: account.displayName ?? null,
                avatarUrl: account.avatarUrl ?? null,
                role: account.role,
                masjidId: account.masjidId,
                masjid: account.masjid
                    ? {
                        id: account.masjid.id,
                        slug: account.masjid.slug,
                        name: account.masjid.name,
                        status: account.masjid.status,
                    }
                    : null,
            },
            onboardingRequired: account.masjidId === null && account.role === 'PENDING_USER',
        };
    }
    async createSessionForAccount(adminId) {
        const account = await this.prisma.adminAccount.findUnique({
            where: { id: adminId },
            include: { masjid: true },
        });
        if (!account ||
            !account.isActive ||
            isMasjidBlockedForAccount(account.role, account.masjid)) {
            throw new common_1.UnauthorizedException('Account is inactive');
        }
        return this.issueSession(account);
    }
    async login(username, password) {
        const normalized = username.trim().toLowerCase();
        const account = await this.prisma.adminAccount.findUnique({
            where: { username: normalized },
            include: { masjid: true },
        });
        const valid = (0, auth_crypto_1.verifyPassword)(password, account?.passwordHash ?? auth_crypto_1.DUMMY_PASSWORD_HASH);
        if (!account ||
            !account.passwordHash ||
            !valid ||
            !account.isActive ||
            isMasjidBlockedForAccount(account.role, account.masjid)) {
            throw new common_1.UnauthorizedException('Invalid username or password');
        }
        return this.issueSession(account);
    }
    async logout(token) {
        await this.prisma.adminSession.deleteMany({
            where: { tokenHash: (0, auth_crypto_1.sha256)(token) },
        });
    }
    async authenticateSession(token) {
        const session = await this.prisma.adminSession.findUnique({
            where: { tokenHash: (0, auth_crypto_1.sha256)(token) },
            include: { admin: { include: { masjid: true } } },
        });
        if (!session ||
            session.expiresAt <= new Date() ||
            !session.admin.isActive ||
            isMasjidBlockedForAccount(session.admin.role, session.admin.masjid))
            return null;
        const role = session.admin.role;
        return {
            actorId: session.admin.id,
            username: session.admin.username,
            email: session.admin.email ?? null,
            displayName: session.admin.displayName ?? null,
            avatarUrl: session.admin.avatarUrl ?? null,
            role,
            masjidId: session.admin.masjidId,
            masjidStatus: session.admin.masjid?.status ?? null,
            authType: 'session',
            scopes: ['admin:read', 'admin:write'],
            permissions: [...(permissions_1.ROLE_PERMISSIONS[role] ?? [])],
            csrfHash: session.csrfHash,
        };
    }
    async authenticateApiKey(key) {
        const credential = await this.prisma.apiCredential.findUnique({
            where: { keyHash: (0, auth_crypto_1.sha256)(key) },
            include: { masjid: true },
        });
        if (!credential ||
            credential.revokedAt ||
            (credential.expiresAt && credential.expiresAt <= new Date()) ||
            !credential.masjid.isActive ||
            credential.masjid.status !== 'ACTIVE')
            return null;
        void this.prisma.apiCredential
            .update({
            where: { id: credential.id },
            data: { lastUsedAt: new Date() },
        })
            .catch(() => undefined);
        return {
            actorId: credential.createdBy ?? 0,
            username: credential.name,
            role: 'MASJID_ADMIN',
            masjidId: credential.masjidId,
            authType: 'api-key',
            scopes: JSON.parse(credential.scopes),
        };
    }
};
exports.AuthService = AuthService;
exports.AuthService = AuthService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], AuthService);
//# sourceMappingURL=auth.service.js.map