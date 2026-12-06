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
exports.OnboardingController = void 0;
const common_1 = require("@nestjs/common");
const class_validator_1 = require("class-validator");
const admin_session_guard_1 = require("../auth/admin-session.guard");
const prisma_service_1 = require("../prisma/prisma.service");
const throttler_1 = require("@nestjs/throttler");
const iqama_rules_seed_1 = require("../iqama-rules/iqama-rules.seed");
class CreateMasjidOnboardingDto {
    name;
    slug;
    address;
    latitude;
    longitude;
    timezone;
    themeColor;
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(2),
    __metadata("design:type", String)
], CreateMasjidOnboardingDto.prototype, "name", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    __metadata("design:type", String)
], CreateMasjidOnboardingDto.prototype, "slug", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateMasjidOnboardingDto.prototype, "address", void 0);
__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(-90),
    (0, class_validator_1.Max)(90),
    __metadata("design:type", Number)
], CreateMasjidOnboardingDto.prototype, "latitude", void 0);
__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(-180),
    (0, class_validator_1.Max)(180),
    __metadata("design:type", Number)
], CreateMasjidOnboardingDto.prototype, "longitude", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], CreateMasjidOnboardingDto.prototype, "timezone", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^#[0-9a-fA-F]{6}$/),
    __metadata("design:type", String)
], CreateMasjidOnboardingDto.prototype, "themeColor", void 0);
let OnboardingController = class OnboardingController {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async createMasjid(dto, req) {
        const principal = req.principal;
        if (principal.role !== 'PENDING_USER' || principal.masjidId !== null) {
            throw new common_1.BadRequestException('Only users without a masjid can complete onboarding');
        }
        try {
            new Intl.DateTimeFormat('en-US', { timeZone: dto.timezone }).format();
        }
        catch {
            throw new common_1.BadRequestException('timezone must be a valid IANA timezone');
        }
        const status = process.env.AUTO_APPROVE_SIGNUPS === 'true'
            ? 'ACTIVE'
            : 'PENDING_APPROVAL';
        try {
            return await this.prisma.$transaction(async (tx) => {
                const masjid = await tx.masjid.create({
                    data: {
                        name: dto.name.trim(),
                        slug: dto.slug,
                        address: dto.address,
                        latitude: dto.latitude,
                        longitude: dto.longitude,
                        timezone: dto.timezone,
                        themeColor: dto.themeColor,
                        status,
                    },
                });
                await tx.iqamaRuleVersion.create({
                    data: {
                        masjidId: masjid.id,
                        effectiveFrom: '2026-11-13',
                        settings: JSON.stringify(iqama_rules_seed_1.DEFAULT_RULE_SET),
                        createdBy: `onboarding:${principal.actorId}`,
                        reason: 'Initial self-service masjid defaults',
                    },
                });
                const claimed = await tx.adminAccount.updateMany({
                    where: {
                        id: principal.actorId,
                        role: 'PENDING_USER',
                        masjidId: null,
                    },
                    data: { role: 'MASJID_OWNER', masjidId: masjid.id },
                });
                if (claimed.count !== 1) {
                    throw new common_1.ConflictException('Account has already completed onboarding');
                }
                await tx.auditLog.create({
                    data: {
                        actorId: principal.actorId,
                        actorRole: 'MASJID_OWNER',
                        masjidId: masjid.id,
                        action: 'MASJID_SELF_REGISTERED',
                        resourceType: 'Masjid',
                        resourceId: String(masjid.id),
                        afterJson: JSON.stringify({ slug: masjid.slug, status }),
                    },
                });
                return { masjid, status, approvalRequired: status !== 'ACTIVE' };
            });
        }
        catch (error) {
            if (error?.code === 'P2002') {
                throw new common_1.BadRequestException('That masjid name or slug is already registered');
            }
            throw error;
        }
    }
};
exports.OnboardingController = OnboardingController;
__decorate([
    (0, common_1.Post)('masjid'),
    (0, throttler_1.Throttle)({ admin: { limit: 3, ttl: 300_000 } }),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [CreateMasjidOnboardingDto, Object]),
    __metadata("design:returntype", Promise)
], OnboardingController.prototype, "createMasjid", null);
exports.OnboardingController = OnboardingController = __decorate([
    (0, common_1.Controller)('api/v1/onboarding'),
    (0, common_1.UseGuards)(admin_session_guard_1.AdminSessionGuard),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], OnboardingController);
//# sourceMappingURL=onboarding.controller.js.map