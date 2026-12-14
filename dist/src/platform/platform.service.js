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
exports.PlatformService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const auth_crypto_1 = require("../auth/auth.crypto");
const iqama_rules_seed_1 = require("../iqama-rules/iqama-rules.seed");
const schedule_builder_service_1 = require("../schedule-builder/schedule-builder.service");
const mail_service_1 = require("../mail/mail.service");
const masjid_logo_service_1 = require("../storage/masjid-logo.service");
const website_url_1 = require("../common/website-url");
function validateTimezone(timezone) {
    try {
        new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format();
    }
    catch {
        throw new common_1.BadRequestException('timezone must be a valid IANA timezone');
    }
}
function isUniqueConstraintError(error) {
    const code = error?.code;
    return (code === 'P2002' ||
        String(error).toLowerCase().includes('unique constraint'));
}
let PlatformService = class PlatformService {
    prisma;
    scheduleBuilder;
    mail;
    logos;
    constructor(prisma, scheduleBuilder, mail, logos) {
        this.prisma = prisma;
        this.scheduleBuilder = scheduleBuilder;
        this.mail = mail;
        this.logos = logos;
    }
    async provision(dto, actorId) {
        validateTimezone(dto.timezone);
        const websiteUrl = (0, website_url_1.normalizeOptionalWebsiteUrl)(dto.websiteUrl);
        const trimmedAdminEmail = dto.adminEmail?.trim().toLowerCase() ?? '';
        const hasEmail = Boolean(trimmedAdminEmail);
        const hasPassword = Boolean(dto.adminPassword);
        if (hasEmail !== hasPassword) {
            throw new common_1.BadRequestException('Both adminEmail and adminPassword are required when adding an initial administrator');
        }
        if (hasPassword && dto.adminPassword.length < 11) {
            throw new common_1.BadRequestException('adminPassword must be at least 11 characters');
        }
        const key = (0, auth_crypto_1.generateApiKey)();
        const passwordHash = hasPassword
            ? await (0, auth_crypto_1.hashPasswordAsync)(dto.adminPassword)
            : null;
        try {
            return await this.prisma.$transaction(async (tx) => {
                const masjid = await tx.masjid.create({
                    data: {
                        name: dto.name.trim(),
                        slug: dto.slug,
                        address: dto.address,
                        ...(websiteUrl !== undefined ? { websiteUrl } : {}),
                        latitude: dto.latitude,
                        longitude: dto.longitude,
                        timezone: dto.timezone,
                        status: 'PENDING_APPROVAL',
                        ...(dto.themeColor ? { themeColor: dto.themeColor } : {}),
                    },
                });
                const admin = hasEmail && passwordHash
                    ? await tx.adminAccount.create({
                        data: {
                            email: trimmedAdminEmail,
                            passwordHash,
                            role: 'MASJID_OWNER',
                            masjidId: masjid.id,
                        },
                    })
                    : null;
                await tx.iqamaRuleVersion.create({
                    data: {
                        masjidId: masjid.id,
                        effectiveFrom: '2026-11-13',
                        settings: JSON.stringify(iqama_rules_seed_1.DEFAULT_RULE_SET),
                        createdBy: `platform:${actorId}`,
                        reason: 'Initial partner masjid defaults',
                    },
                });
                const credential = await tx.apiCredential.create({
                    data: {
                        masjidId: masjid.id,
                        name: dto.apiKeyName ?? 'Default integration',
                        keyPrefix: key.prefix,
                        keyHash: key.hash,
                        scopes: JSON.stringify(['schedule:read', 'hijri:read']),
                        createdBy: actorId,
                    },
                });
                await tx.auditLog.create({
                    data: {
                        actorId,
                        actorRole: 'PLATFORM_ADMIN',
                        masjidId: masjid.id,
                        action: 'MASJID_PROVISIONED',
                        resourceType: 'Masjid',
                        resourceId: String(masjid.id),
                        afterJson: JSON.stringify({
                            slug: masjid.slug,
                            adminId: admin?.id ?? null,
                            credentialId: credential.id,
                        }),
                    },
                });
                return {
                    masjid,
                    ...(admin ? { admin: { id: admin.id, email: admin.email } } : {}),
                    apiCredential: {
                        id: credential.id,
                        name: credential.name,
                        keyPrefix: credential.keyPrefix,
                        key: key.plaintext,
                    },
                };
            });
        }
        catch (error) {
            if (isUniqueConstraintError(error)) {
                throw new common_1.ConflictException('Masjid slug or administrator username already exists');
            }
            throw error;
        }
    }
    list() {
        return this.prisma.masjid.findMany({
            orderBy: { name: 'asc' },
            select: {
                id: true,
                slug: true,
                name: true,
                address: true,
                websiteUrl: true,
                latitude: true,
                longitude: true,
                timezone: true,
                themeColor: true,
                isActive: true,
                status: true,
                logoUrl: true,
                logoUpdatedAt: true,
                createdAt: true,
                updatedAt: true,
                _count: { select: { admins: true, apiCredentials: true } },
            },
        });
    }
    async update(id, dto, actorId) {
        const before = await this.prisma.masjid.findUnique({ where: { id } });
        if (!before)
            throw new common_1.NotFoundException('Masjid not found');
        if (dto.timezone)
            validateTimezone(dto.timezone);
        const data = {
            ...dto,
            ...(dto.websiteUrl !== undefined
                ? { websiteUrl: (0, website_url_1.normalizeOptionalWebsiteUrl)(dto.websiteUrl) ?? null }
                : {}),
            ...(dto.status === 'SUSPENDED' ? { isActive: false } : {}),
            ...(dto.status === 'ACTIVE' ? { isActive: true } : {}),
        };
        const updated = await this.prisma.masjid.update({
            where: { id },
            data,
        });
        await this.scheduleBuilder?.invalidateCache(undefined, undefined, id);
        await this.prisma.auditLog.create({
            data: {
                actorId,
                actorRole: 'PLATFORM_ADMIN',
                masjidId: id,
                action: 'MASJID_UPDATED',
                resourceType: 'Masjid',
                resourceId: String(id),
                beforeJson: JSON.stringify(before),
                afterJson: JSON.stringify(updated),
            },
        });
        if (before.status === 'PENDING_APPROVAL' &&
            updated.status === 'ACTIVE' &&
            this.mail) {
            const admins = (await this.prisma.adminAccount?.findMany?.({
                where: { masjidId: id, isActive: true },
                select: { email: true, displayName: true },
            })) ?? [];
            for (const admin of admins) {
                await this.mail.sendApprovalEmail({
                    to: admin.email,
                    displayName: admin.displayName,
                    masjidName: updated.name,
                });
            }
        }
        const { logoKey: _logoKey, ...safeUpdated } = updated;
        return safeUpdated;
    }
    async createAdmin(masjidId, email, password, actorId, role = 'MASJID_ADMIN', actorRole = 'PLATFORM_ADMIN') {
        if (password.length < 11) {
            throw new common_1.BadRequestException('password must be at least 11 characters');
        }
        if (!(await this.prisma.masjid.findUnique({ where: { id: masjidId } }))) {
            throw new common_1.NotFoundException('Masjid not found');
        }
        const passwordHash = await (0, auth_crypto_1.hashPasswordAsync)(password);
        let admin;
        try {
            admin = await this.prisma.adminAccount.create({
                data: {
                    email: email.trim().toLowerCase(),
                    passwordHash,
                    role,
                    masjidId,
                },
            });
        }
        catch (error) {
            if (isUniqueConstraintError(error)) {
                throw new common_1.ConflictException('Administrator email already exists');
            }
            throw error;
        }
        await this.prisma.auditLog.create({
            data: {
                actorId,
                actorRole,
                masjidId,
                action: 'ADMIN_CREATED',
                resourceType: 'AdminAccount',
                resourceId: String(admin.id),
                afterJson: JSON.stringify({
                    email: admin.email,
                    role: admin.role,
                }),
            },
        });
        return {
            id: admin.id,
            email: admin.email,
            role: admin.role,
            masjidId,
        };
    }
    async createCredential(masjidId, name, scopes, actorId, actorRole = 'PLATFORM_ADMIN') {
        const masjid = await this.prisma.masjid.findUnique({
            where: { id: masjidId },
        });
        if (!masjid) {
            throw new common_1.NotFoundException('Masjid not found');
        }
        if (actorRole !== 'PLATFORM_ADMIN' &&
            (!masjid.isActive || masjid.status !== 'ACTIVE')) {
            throw new common_1.BadRequestException('API credentials can only be created after masjid approval');
        }
        const allowed = new Set(['schedule:read', 'hijri:read']);
        if (!scopes.length || scopes.some((scope) => !allowed.has(scope))) {
            throw new common_1.BadRequestException('Only schedule:read and hijri:read scopes are available');
        }
        const key = (0, auth_crypto_1.generateApiKey)();
        const credential = await this.prisma.apiCredential.create({
            data: {
                masjidId,
                name,
                keyPrefix: key.prefix,
                keyHash: key.hash,
                scopes: JSON.stringify(scopes),
                createdBy: actorId,
            },
        });
        await this.prisma.auditLog.create({
            data: {
                actorId,
                actorRole,
                masjidId,
                action: 'API_CREDENTIAL_CREATED',
                resourceType: 'ApiCredential',
                resourceId: String(credential.id),
                afterJson: JSON.stringify({ name, keyPrefix: key.prefix, scopes }),
            },
        });
        return {
            id: credential.id,
            name,
            keyPrefix: key.prefix,
            scopes,
            key: key.plaintext,
        };
    }
    async listAdmins(masjidId) {
        return this.prisma.adminAccount.findMany({
            where: {
                masjidId,
                role: { in: ['MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR'] },
            },
            select: {
                id: true,
                email: true,
                displayName: true,
                role: true,
                isActive: true,
                createdAt: true,
                lastLoginAt: true,
            },
        });
    }
    async updateAdmin(masjidId, adminId, actorId, input, actorRole = 'PLATFORM_ADMIN') {
        const existing = await this.prisma.adminAccount.findFirst({
            where: {
                id: adminId,
                masjidId,
                role: { in: ['MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR'] },
            },
        });
        if (!existing) {
            throw new common_1.NotFoundException('Masjid administrator not found');
        }
        if (!input.password &&
            input.isActive === undefined &&
            input.role === undefined) {
            throw new common_1.BadRequestException('Provide a password reset, role change, or isActive change');
        }
        if (actorRole !== 'PLATFORM_ADMIN' &&
            adminId === actorId &&
            (input.isActive === false ||
                (input.role !== undefined && input.role !== existing.role))) {
            throw new common_1.BadRequestException('You cannot deactivate or change your own role');
        }
        if (input.password && input.password.length < 11) {
            throw new common_1.BadRequestException('password must be at least 11 characters');
        }
        const passwordHash = input.password
            ? await (0, auth_crypto_1.hashPasswordAsync)(input.password)
            : undefined;
        const updated = await this.prisma.adminAccount.update({
            where: { id: adminId },
            data: {
                ...(passwordHash ? { passwordHash } : {}),
                ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
                ...(input.role !== undefined ? { role: input.role } : {}),
            },
        });
        if (input.password ||
            input.isActive === false ||
            input.role !== undefined) {
            await this.prisma.adminSession.deleteMany({ where: { adminId } });
        }
        await this.prisma.auditLog.create({
            data: {
                actorId,
                actorRole,
                masjidId,
                action: input.password
                    ? 'ADMIN_PASSWORD_RESET'
                    : input.role !== undefined
                        ? 'ADMIN_ROLE_UPDATED'
                        : 'ADMIN_STATUS_UPDATED',
                resourceType: 'AdminAccount',
                resourceId: String(adminId),
                beforeJson: JSON.stringify({
                    isActive: existing.isActive,
                    role: existing.role,
                }),
                afterJson: JSON.stringify({
                    isActive: updated.isActive,
                    role: updated.role,
                }),
            },
        });
        return {
            id: updated.id,
            email: updated.email,
            role: updated.role,
            isActive: updated.isActive,
        };
    }
    async listCredentials(masjidId) {
        return this.prisma.apiCredential.findMany({
            where: { masjidId },
            select: {
                id: true,
                name: true,
                keyPrefix: true,
                scopes: true,
                createdAt: true,
                lastUsedAt: true,
                expiresAt: true,
                revokedAt: true,
            },
            orderBy: { createdAt: 'desc' },
        });
    }
    async revokeCredential(id, actorId, masjidId, actorRole = 'PLATFORM_ADMIN') {
        const existing = await this.prisma.apiCredential.findFirst({
            where: { id, masjidId },
        });
        if (!existing)
            throw new common_1.NotFoundException('API credential not found');
        const updated = await this.prisma.apiCredential.update({
            where: { id },
            data: { revokedAt: new Date() },
        });
        await this.prisma.auditLog.create({
            data: {
                actorId,
                actorRole,
                masjidId: existing.masjidId,
                action: 'API_CREDENTIAL_REVOKED',
                resourceType: 'ApiCredential',
                resourceId: String(id),
            },
        });
        return { id: updated.id, revokedAt: updated.revokedAt };
    }
    async listAccessRequests(status) {
        const requests = await this.prisma.accessRequest.findMany({
            where: status ? { status } : undefined,
            include: {
                adminAccount: {
                    select: {
                        id: true,
                        email: true,
                        displayName: true,
                        avatarUrl: true,
                        role: true,
                        masjidId: true,
                        isActive: true,
                    },
                },
                requestedMasjid: {
                    select: { id: true, name: true, slug: true },
                },
            },
            orderBy: [{ createdAt: 'desc' }],
        });
        return requests.map((item) => ({
            id: item.id,
            status: item.status,
            message: item.message,
            requestedMasjidId: item.requestedMasjidId,
            requestedMasjidName: item.requestedMasjidName,
            requestedMasjid: item.requestedMasjid,
            reviewNote: item.reviewNote,
            reviewedAt: item.reviewedAt,
            createdAt: item.createdAt,
            updatedAt: item.updatedAt,
            applicant: item.adminAccount,
        }));
    }
    async approveAccessRequest(requestId, dto, actorId) {
        const result = await this.prisma.$transaction(async (tx) => {
            const request = await tx.accessRequest.findUnique({
                where: { id: requestId },
                include: {
                    adminAccount: {
                        select: { id: true, email: true, role: true, masjidId: true },
                    },
                },
            });
            if (!request) {
                throw new common_1.NotFoundException('Access request not found');
            }
            if (request.status !== 'PENDING') {
                throw new common_1.ConflictException(`Access request has already been ${request.status.toLowerCase()}`);
            }
            let targetMasjidId = null;
            if (dto.role !== 'PLATFORM_ADMIN') {
                if (!dto.masjidId) {
                    throw new common_1.BadRequestException('masjidId is required for masjid roles');
                }
                const masjid = await tx.masjid.findUnique({
                    where: { id: dto.masjidId },
                    select: {
                        id: true,
                        name: true,
                        slug: true,
                        isActive: true,
                        status: true,
                    },
                });
                if (!masjid) {
                    throw new common_1.NotFoundException('Target masjid not found');
                }
                if (!masjid.isActive || masjid.status === 'SUSPENDED') {
                    throw new common_1.BadRequestException('Cannot assign a user to a suspended or inactive masjid');
                }
                targetMasjidId = masjid.id;
            }
            const assigned = await tx.adminAccount.updateMany({
                where: {
                    id: request.adminAccountId,
                    role: 'PENDING_USER',
                    masjidId: null,
                },
                data: {
                    role: dto.role,
                    masjidId: targetMasjidId,
                    isActive: true,
                },
            });
            if (assigned.count !== 1) {
                throw new common_1.ConflictException('Applicant account has already been assigned to a masjid');
            }
            const updatedRequest = await tx.accessRequest.update({
                where: { id: requestId },
                data: {
                    status: 'APPROVED',
                    requestedMasjidId: dto.role === 'PLATFORM_ADMIN'
                        ? request.requestedMasjidId
                        : targetMasjidId,
                    reviewedBy: actorId,
                    reviewedAt: new Date(),
                    reviewNote: dto.reviewNote?.trim() || null,
                },
                include: {
                    adminAccount: {
                        select: {
                            id: true,
                            email: true,
                            displayName: true,
                            avatarUrl: true,
                            role: true,
                            masjidId: true,
                            isActive: true,
                        },
                    },
                    requestedMasjid: {
                        select: { id: true, name: true, slug: true },
                    },
                },
            });
            await tx.auditLog.create({
                data: {
                    actorId,
                    actorRole: 'PLATFORM_ADMIN',
                    masjidId: targetMasjidId,
                    action: 'ACCESS_REQUEST_APPROVED',
                    resourceType: 'AccessRequest',
                    resourceId: String(requestId),
                    afterJson: JSON.stringify({
                        adminAccountId: request.adminAccountId,
                        email: request.adminAccount.email,
                        masjidId: targetMasjidId,
                        role: dto.role,
                    }),
                },
            });
            return {
                id: updatedRequest.id,
                status: updatedRequest.status,
                message: updatedRequest.message,
                requestedMasjidId: updatedRequest.requestedMasjidId,
                requestedMasjidName: updatedRequest.requestedMasjidName,
                requestedMasjid: updatedRequest.requestedMasjid,
                reviewNote: updatedRequest.reviewNote,
                reviewedAt: updatedRequest.reviewedAt,
                createdAt: updatedRequest.createdAt,
                updatedAt: updatedRequest.updatedAt,
                applicant: updatedRequest.adminAccount,
            };
        });
        await this.mail?.sendApprovalEmail({
            to: result.applicant.email,
            displayName: result.applicant.displayName,
            masjidName: result.requestedMasjid?.name ??
                result.requestedMasjidName ??
                'Iqama Platform',
        });
        return result;
    }
    async rejectAccessRequest(requestId, dto, actorId) {
        return this.prisma.$transaction(async (tx) => {
            const request = await tx.accessRequest.findUnique({
                where: { id: requestId },
            });
            if (!request) {
                throw new common_1.NotFoundException('Access request not found');
            }
            if (request.status !== 'PENDING') {
                throw new common_1.ConflictException(`Access request has already been ${request.status.toLowerCase()}`);
            }
            const updatedRequest = await tx.accessRequest.update({
                where: { id: requestId },
                data: {
                    status: 'REJECTED',
                    reviewedBy: actorId,
                    reviewedAt: new Date(),
                    reviewNote: dto.reviewNote?.trim() || null,
                },
                include: {
                    adminAccount: {
                        select: {
                            id: true,
                            email: true,
                            displayName: true,
                            avatarUrl: true,
                            role: true,
                            masjidId: true,
                            isActive: true,
                        },
                    },
                    requestedMasjid: {
                        select: { id: true, name: true, slug: true },
                    },
                },
            });
            await tx.auditLog.create({
                data: {
                    actorId,
                    actorRole: 'PLATFORM_ADMIN',
                    masjidId: request.requestedMasjidId,
                    action: 'ACCESS_REQUEST_REJECTED',
                    resourceType: 'AccessRequest',
                    resourceId: String(requestId),
                    afterJson: JSON.stringify({
                        adminAccountId: request.adminAccountId,
                        reviewNote: updatedRequest.reviewNote,
                    }),
                },
            });
            return {
                id: updatedRequest.id,
                status: updatedRequest.status,
                message: updatedRequest.message,
                requestedMasjidId: updatedRequest.requestedMasjidId,
                requestedMasjidName: updatedRequest.requestedMasjidName,
                requestedMasjid: updatedRequest.requestedMasjid,
                reviewNote: updatedRequest.reviewNote,
                reviewedAt: updatedRequest.reviewedAt,
                createdAt: updatedRequest.createdAt,
                updatedAt: updatedRequest.updatedAt,
                applicant: updatedRequest.adminAccount,
            };
        });
    }
    async deleteMasjid(id, actorId) {
        const masjid = await this.prisma.masjid.findUnique({ where: { id } });
        if (!masjid) {
            throw new common_1.NotFoundException(`Masjid ${id} not found`);
        }
        const totalMasjids = await this.prisma.masjid.count();
        if (totalMasjids <= 1) {
            throw new common_1.BadRequestException('Cannot delete the last remaining masjid');
        }
        await this.prisma.$transaction(async (tx) => {
            await tx.override.deleteMany({ where: { masjidId: id } });
            await tx.specialPrayer.deleteMany({ where: { masjidId: id } });
            await tx.qiyamConfig.deleteMany({ where: { masjidId: id } });
            await tx.iqamaRuleVersion.deleteMany({ where: { masjidId: id } });
            await tx.apiCredential.deleteMany({ where: { masjidId: id } });
            await tx.masjidInvite.deleteMany({ where: { masjidId: id } });
            await tx.accessRequest.updateMany({
                where: { requestedMasjidId: id },
                data: { requestedMasjidId: null },
            });
            await tx.adminSession.deleteMany({ where: { admin: { masjidId: id } } });
            await tx.adminAccount.updateMany({
                where: { masjidId: id },
                data: { masjidId: null, isActive: false },
            });
            await tx.auditLog.deleteMany({ where: { masjidId: id } });
            await tx.masjid.delete({ where: { id } });
            await tx.auditLog.create({
                data: {
                    actorId,
                    actorRole: 'PLATFORM_ADMIN',
                    action: 'MASJID_DELETED',
                    resourceType: 'Masjid',
                    resourceId: String(id),
                    beforeJson: JSON.stringify({
                        id: masjid.id,
                        slug: masjid.slug,
                        name: masjid.name,
                        status: masjid.status,
                    }),
                },
            });
        });
        const logoRef = masjid.logoKey ?? masjid.logoUrl;
        if (logoRef) {
            await this.logos?.delete(logoRef);
        }
        return {
            deleted: true,
            id: masjid.id,
            slug: masjid.slug,
            name: masjid.name,
        };
    }
    async listAllUsers() {
        return this.prisma.adminAccount.findMany({
            orderBy: [{ createdAt: 'desc' }, { email: 'asc' }],
            select: {
                id: true,
                email: true,
                displayName: true,
                role: true,
                isActive: true,
                masjidId: true,
                lastLoginAt: true,
                createdAt: true,
                masjid: {
                    select: {
                        id: true,
                        slug: true,
                        name: true,
                    },
                },
            },
        });
    }
    async deleteUser(userId, actorId, expectedMasjidId) {
        if (userId === actorId) {
            throw new common_1.BadRequestException('Cannot delete your own account');
        }
        const existing = await this.prisma.adminAccount.findUnique({
            where: { id: userId },
            select: {
                id: true,
                email: true,
                displayName: true,
                role: true,
                isActive: true,
                masjidId: true,
            },
        });
        if (!existing) {
            throw new common_1.NotFoundException(`Admin user ${userId} not found`);
        }
        if (expectedMasjidId !== undefined &&
            existing.masjidId !== expectedMasjidId) {
            throw new common_1.NotFoundException(`Admin user ${userId} not found for masjid ${expectedMasjidId}`);
        }
        if (existing.role === 'PLATFORM_ADMIN' && existing.isActive) {
            const activePlatformAdmins = await this.prisma.adminAccount.count({
                where: { role: 'PLATFORM_ADMIN', isActive: true },
            });
            if (activePlatformAdmins <= 1) {
                throw new common_1.BadRequestException('Cannot delete the last active platform administrator');
            }
        }
        await this.prisma.$transaction(async (tx) => {
            await tx.masjidInvite.deleteMany({ where: { invitedBy: userId } });
            await tx.auditLog.updateMany({
                where: { actorId: userId },
                data: { actorId: null },
            });
            await tx.adminAccount.delete({ where: { id: userId } });
            await tx.auditLog.create({
                data: {
                    actorId,
                    actorRole: 'PLATFORM_ADMIN',
                    masjidId: existing.masjidId,
                    action: 'ADMIN_USER_DELETED',
                    resourceType: 'AdminAccount',
                    resourceId: String(userId),
                    beforeJson: JSON.stringify({
                        id: existing.id,
                        email: existing.email,
                        displayName: existing.displayName,
                        role: existing.role,
                        isActive: existing.isActive,
                        masjidId: existing.masjidId,
                    }),
                },
            });
        });
        return {
            deleted: true,
            id: existing.id,
            email: existing.email,
        };
    }
};
exports.PlatformService = PlatformService;
exports.PlatformService = PlatformService = __decorate([
    (0, common_1.Injectable)(),
    __param(1, (0, common_1.Optional)()),
    __param(2, (0, common_1.Optional)()),
    __param(3, (0, common_1.Optional)()),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService, schedule_builder_service_1.ScheduleBuilderService, mail_service_1.MailService, masjid_logo_service_1.MasjidLogoService])
], PlatformService);
//# sourceMappingURL=platform.service.js.map