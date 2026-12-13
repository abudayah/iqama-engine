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
exports.AuthService = void 0;
const common_1 = require("@nestjs/common");
const crypto_1 = require("crypto");
const prisma_service_1 = require("../prisma/prisma.service");
const auth_crypto_1 = require("./auth.crypto");
const permissions_1 = require("./permissions");
const mail_service_1 = require("../mail/mail.service");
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
    mail;
    constructor(prisma, mail) {
        this.prisma = prisma;
        this.mail = mail;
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
                email: account.email,
                displayName: account.displayName ?? null,
                avatarUrl: account.avatarUrl ?? null,
                role: account.role,
                masjidId: account.masjidId,
                emailVerified: account.emailVerified ?? true,
                permissions: [...(permissions_1.ROLE_PERMISSIONS[account.role] ?? [])],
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
            emailVerificationRequired: !(account.emailVerified ?? true),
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
    async register(displayName, email, password) {
        const trimmedName = displayName.trim();
        if (trimmedName.length < 2 || trimmedName.length > 120) {
            throw new common_1.BadRequestException('displayName must be between 2 and 120 characters');
        }
        const normalized = email.trim().toLowerCase();
        if (password.length < 8 || password.length > 128) {
            throw new common_1.BadRequestException('password must be between 8 and 128 characters');
        }
        const existing = await this.prisma.adminAccount.findUnique({
            where: { email: normalized },
            select: { id: true },
        });
        if (existing) {
            throw new common_1.ConflictException('An account with this email already exists');
        }
        const passwordHash = await (0, auth_crypto_1.hashPasswordAsync)(password);
        const code = String((0, crypto_1.randomInt)(100000, 1000000));
        const codeHash = (0, auth_crypto_1.sha256)(code);
        const expiresAt = new Date(Date.now() + 20 * 60 * 1000);
        try {
            const account = await this.prisma.adminAccount.create({
                data: {
                    email: normalized,
                    displayName: trimmedName,
                    passwordHash,
                    role: 'PENDING_USER',
                    masjidId: null,
                    isActive: true,
                    emailVerified: false,
                    emailVerificationCodeHash: codeHash,
                    emailVerificationExpiresAt: expiresAt,
                },
                include: { masjid: true },
            });
            await this.mail?.sendVerificationEmail({
                to: account.email,
                displayName: account.displayName,
                code,
            });
            return this.issueSession(account);
        }
        catch (error) {
            const code = error?.code;
            if (code === 'P2002' ||
                String(error).toLowerCase().includes('unique constraint')) {
                throw new common_1.ConflictException('An account with this email already exists');
            }
            throw error;
        }
    }
    async login(email, password) {
        const normalized = email.trim().toLowerCase();
        const account = await this.prisma.adminAccount.findUnique({
            where: { email: normalized },
            include: { masjid: true },
        });
        const valid = await (0, auth_crypto_1.verifyPasswordAsync)(password, account?.passwordHash ?? auth_crypto_1.DUMMY_PASSWORD_HASH);
        if (!account ||
            !account.passwordHash ||
            !valid ||
            !account.isActive ||
            isMasjidBlockedForAccount(account.role, account.masjid)) {
            throw new common_1.UnauthorizedException('Invalid email or password');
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
            email: session.admin.email,
            displayName: session.admin.displayName ?? null,
            avatarUrl: session.admin.avatarUrl ?? null,
            role,
            masjidId: session.admin.masjidId,
            masjidStatus: session.admin.masjid?.status ?? null,
            emailVerified: session.admin.emailVerified ?? true,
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
            email: credential.name,
            role: 'MASJID_ADMIN',
            masjidId: credential.masjidId,
            authType: 'api-key',
            scopes: JSON.parse(credential.scopes),
        };
    }
    formatAccount(account) {
        return {
            id: account.id,
            email: account.email,
            displayName: account.displayName ?? null,
            avatarUrl: account.avatarUrl ?? null,
            role: account.role,
            masjidId: account.masjidId,
            emailVerified: account.emailVerified ?? true,
            permissions: [...(permissions_1.ROLE_PERMISSIONS[account.role] ?? [])],
            masjid: account.masjid
                ? {
                    id: account.masjid.id,
                    slug: account.masjid.slug,
                    name: account.masjid.name,
                    status: account.masjid.status,
                }
                : null,
        };
    }
    async verifyEmail(code, opts) {
        const normalizedEmail = opts.email?.trim().toLowerCase();
        const account = opts.actorId
            ? await this.prisma.adminAccount.findUnique({
                where: { id: opts.actorId },
                include: { masjid: true },
            })
            : normalizedEmail
                ? await this.prisma.adminAccount.findUnique({
                    where: { email: normalizedEmail },
                    include: { masjid: true },
                })
                : null;
        if (!account || !account.isActive) {
            throw new common_1.BadRequestException('Invalid or expired verification code');
        }
        if (account.emailVerified) {
            return { verified: true, account: this.formatAccount(account) };
        }
        if (!account.emailVerificationCodeHash ||
            !account.emailVerificationExpiresAt ||
            account.emailVerificationExpiresAt <= new Date() ||
            !(0, auth_crypto_1.safeEqualHex)(account.emailVerificationCodeHash, (0, auth_crypto_1.sha256)(code.trim()))) {
            throw new common_1.BadRequestException('Invalid or expired verification code');
        }
        const updated = await this.prisma.adminAccount.update({
            where: { id: account.id },
            data: {
                emailVerified: true,
                emailVerificationCodeHash: null,
                emailVerificationExpiresAt: null,
            },
            include: { masjid: true },
        });
        return { verified: true, account: this.formatAccount(updated) };
    }
    async resendVerification(opts) {
        const normalizedEmail = opts.email?.trim().toLowerCase();
        const account = opts.actorId
            ? await this.prisma.adminAccount.findUnique({
                where: { id: opts.actorId },
            })
            : normalizedEmail
                ? await this.prisma.adminAccount.findUnique({
                    where: { email: normalizedEmail },
                })
                : null;
        if (!account || !account.isActive || account.emailVerified) {
            return { sent: true };
        }
        const code = String((0, crypto_1.randomInt)(100000, 1000000));
        const codeHash = (0, auth_crypto_1.sha256)(code);
        const expiresAt = new Date(Date.now() + 20 * 60 * 1000);
        await this.prisma.adminAccount.update({
            where: { id: account.id },
            data: {
                emailVerificationCodeHash: codeHash,
                emailVerificationExpiresAt: expiresAt,
            },
        });
        await this.mail?.sendVerificationEmail({
            to: account.email,
            displayName: account.displayName,
            code,
        });
        return { sent: true };
    }
};
exports.AuthService = AuthService;
exports.AuthService = AuthService = __decorate([
    (0, common_1.Injectable)(),
    __param(1, (0, common_1.Optional)()),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService, mail_service_1.MailService])
], AuthService);
//# sourceMappingURL=auth.service.js.map