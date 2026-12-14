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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PartnerAdminController = exports.EidPrayerDto = exports.EidSlotDto = void 0;
const common_1 = require("@nestjs/common");
const class_validator_1 = require("class-validator");
const class_transformer_1 = require("class-transformer");
const prisma_service_1 = require("../prisma/prisma.service");
const schedule_builder_service_1 = require("../schedule-builder/schedule-builder.service");
const override_service_1 = require("../override/override.service");
const iqama_rules_service_1 = require("../iqama-rules/iqama-rules.service");
const calendar_override_service_1 = require("../hijri-calendar/calendar-override.service");
const qiyam_config_service_1 = require("../hijri-calendar/qiyam-config.service");
const adhan_config_service_1 = require("../adhan-config/adhan-config.service");
const admin_session_guard_1 = require("../auth/admin-session.guard");
const roles_guard_1 = require("../auth/roles.guard");
const roles_decorator_1 = require("../auth/roles.decorator");
const permissions_guard_1 = require("../auth/permissions.guard");
const permissions_decorator_1 = require("../auth/permissions.decorator");
const create_override_dto_1 = require("../admin/dto/create-override.dto");
const update_override_dto_1 = require("../admin/dto/update-override.dto");
const preview_iqama_rules_dto_1 = require("../iqama-rules/dto/preview-iqama-rules.dto");
const create_iqama_rules_version_dto_1 = require("../iqama-rules/dto/create-iqama-rules-version.dto");
const dto_1 = require("../adhan-config/dto");
const submit_override_dto_1 = require("../hijri-calendar/dto/submit-override.dto");
const hijri_utils_1 = require("../hijri-calendar/hijri-utils");
const website_url_1 = require("../common/website-url");
const dayjs_1 = __importDefault(require("../dayjs"));
class MasjidLocationDto {
    latitude;
    longitude;
    timezone;
    name;
    address;
    websiteUrl;
    themeColor;
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(-90),
    (0, class_validator_1.Max)(90),
    __metadata("design:type", Number)
], MasjidLocationDto.prototype, "latitude", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(-180),
    (0, class_validator_1.Max)(180),
    __metadata("design:type", Number)
], MasjidLocationDto.prototype, "longitude", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], MasjidLocationDto.prototype, "timezone", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], MasjidLocationDto.prototype, "name", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], MasjidLocationDto.prototype, "address", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.ValidateIf)((_, v) => v !== null),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(500),
    __metadata("design:type", Object)
], MasjidLocationDto.prototype, "websiteUrl", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^#[0-9a-fA-F]{6}$/, {
        message: 'themeColor must be a 6-digit hex color (e.g. #465fff)',
    }),
    __metadata("design:type", String)
], MasjidLocationDto.prototype, "themeColor", void 0);
class EidSlotDto {
    label;
    time;
}
exports.EidSlotDto = EidSlotDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(1),
    __metadata("design:type", String)
], EidSlotDto.prototype, "label", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^([01]\d|2[0-3]):[0-5]\d$/),
    __metadata("design:type", String)
], EidSlotDto.prototype, "time", void 0);
class EidPrayerDto {
    type;
    hijriYear;
    date;
    prayers;
}
exports.EidPrayerDto = EidPrayerDto;
__decorate([
    (0, class_validator_1.IsIn)(['EID_AL_FITR', 'EID_AL_ADHA']),
    __metadata("design:type", String)
], EidPrayerDto.prototype, "type", void 0);
__decorate([
    (0, class_validator_1.IsInt)(),
    __metadata("design:type", Number)
], EidPrayerDto.prototype, "hijriYear", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^\d{4}-\d{2}-\d{2}$/),
    __metadata("design:type", String)
], EidPrayerDto.prototype, "date", void 0);
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.ArrayMaxSize)(8),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => EidSlotDto),
    __metadata("design:type", Array)
], EidPrayerDto.prototype, "prayers", void 0);
class QiyamDto {
    hijriYear;
    start_time;
}
__decorate([
    (0, class_validator_1.IsInt)(),
    __metadata("design:type", Number)
], QiyamDto.prototype, "hijriYear", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^([01]\d|2[0-3]):[0-5]\d$/),
    __metadata("design:type", String)
], QiyamDto.prototype, "start_time", void 0);
let PartnerAdminController = class PartnerAdminController {
    prisma;
    scheduleBuilder;
    overrides;
    iqama;
    calendar;
    qiyam;
    adhan;
    constructor(prisma, scheduleBuilder, overrides, iqama, calendar, qiyam, adhan) {
        this.prisma = prisma;
        this.scheduleBuilder = scheduleBuilder;
        this.overrides = overrides;
        this.iqama = iqama;
        this.calendar = calendar;
        this.qiyam = qiyam;
        this.adhan = adhan;
    }
    tenant(req, header) {
        if (['MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR'].includes(req.principal?.role ?? '') &&
            req.principal?.masjidId) {
            if (req.principal.masjidStatus === 'PENDING_APPROVAL') {
                throw new common_1.ForbiddenException('Your masjid is pending platform administrator approval');
            }
            return req.principal.masjidId;
        }
        if (req.principal?.role === 'PLATFORM_ADMIN' &&
            header &&
            /^\d+$/.test(header) &&
            Number(header) > 0) {
            return Number(header);
        }
        throw new common_1.BadRequestException('Platform admins must provide x-masjid-id; partner admins are bound to their own masjid');
    }
    async requireMasjid(masjidId) {
        const masjid = await this.prisma.masjid.findUnique({
            where: { id: masjidId },
        });
        if (!masjid)
            throw new common_1.NotFoundException('Masjid not found');
        return masjid;
    }
    async getMasjid(req, id) {
        const masjid = await this.requireMasjid(this.tenant(req, id));
        const { logoKey: _logoKey, ...safeMasjid } = masjid;
        return safeMasjid;
    }
    async updateMasjid(dto, req, id) {
        const masjidId = this.tenant(req, id);
        await this.requireMasjid(masjidId);
        if (dto.timezone) {
            try {
                new Intl.DateTimeFormat('en-US', { timeZone: dto.timezone }).format();
            }
            catch {
                throw new common_1.BadRequestException('Invalid IANA timezone');
            }
        }
        if (dto.websiteUrl !== undefined) {
            dto.websiteUrl = (0, website_url_1.normalizeOptionalWebsiteUrl)(dto.websiteUrl) ?? null;
        }
        const updated = await this.prisma.masjid.update({
            where: { id: masjidId },
            data: dto,
        });
        await this.scheduleBuilder.invalidateCache(undefined, undefined, masjidId);
        await this.prisma.auditLog.create({
            data: {
                actorId: req.principal.actorId,
                actorRole: req.principal.role,
                masjidId,
                action: 'MASJID_LOCATION_UPDATED',
                resourceType: 'Masjid',
                resourceId: String(masjidId),
                afterJson: JSON.stringify(dto),
            },
        });
        const { logoKey: _logoKey, ...safeUpdated } = updated;
        return safeUpdated;
    }
    async publishMasjid(req, id) {
        const masjidId = this.tenant(req, id);
        const masjid = await this.requireMasjid(masjidId);
        if (masjid.status === 'PENDING_APPROVAL' &&
            req.principal?.role !== 'PLATFORM_ADMIN') {
            throw new common_1.ForbiddenException('Only a platform administrator can approve and publish a pending masjid');
        }
        if (!masjid.isActive || masjid.status === 'SUSPENDED') {
            throw new common_1.ForbiddenException('Suspended or inactive masjids cannot be published');
        }
        const ruleCount = await this.prisma.iqamaRuleVersion.count({
            where: { masjidId },
        });
        if (ruleCount < 1) {
            throw new common_1.BadRequestException('Configure and save at least one Iqama Rules version before publishing');
        }
        const updated = await this.prisma.masjid.update({
            where: { id: masjidId },
            data: { status: 'ACTIVE', isActive: true },
        });
        await this.scheduleBuilder.invalidateCache(undefined, undefined, masjidId);
        await this.prisma.auditLog.create({
            data: {
                actorId: req.principal.actorId,
                actorRole: req.principal.role,
                masjidId,
                action: 'MASJID_PUBLISHED',
                resourceType: 'Masjid',
                resourceId: String(masjidId),
                beforeJson: JSON.stringify({
                    status: masjid.status,
                    isActive: masjid.isActive,
                }),
                afterJson: JSON.stringify({
                    status: updated.status,
                    isActive: updated.isActive,
                }),
            },
        });
        return {
            id: updated.id,
            name: updated.name,
            slug: updated.slug,
            address: updated.address,
            latitude: updated.latitude,
            longitude: updated.longitude,
            timezone: updated.timezone,
            themeColor: updated.themeColor,
            status: updated.status,
            logoUrl: updated.logoUrl,
            logoUpdatedAt: updated.logoUpdatedAt,
        };
    }
    async listOverrides(req, id) {
        const masjidId = this.tenant(req, id);
        await this.requireMasjid(masjidId);
        return this.overrides.listOverrides(masjidId);
    }
    async createOverride(dto, req, id) {
        const masjidId = this.tenant(req, id);
        await this.requireMasjid(masjidId);
        const result = await this.overrides.createOverride(dto, masjidId);
        await this.prisma.auditLog.create({
            data: {
                actorId: req.principal.actorId,
                actorRole: req.principal.role,
                masjidId,
                action: 'OVERRIDE_CREATED',
                resourceType: 'Override',
                resourceId: String(result.id),
                afterJson: JSON.stringify({
                    prayer: result.prayer,
                    value: result.value,
                    startDate: result.startDate,
                    endDate: result.endDate,
                }),
            },
        });
        return result;
    }
    async updateOverride(id, dto, req, target) {
        const masjidId = this.tenant(req, target);
        const existing = await this.overrides.getOverride(id, masjidId);
        const updated = await this.overrides.updateOverride(id, dto, masjidId);
        await this.prisma.auditLog.create({
            data: {
                actorId: req.principal.actorId,
                actorRole: req.principal.role,
                masjidId,
                action: 'OVERRIDE_UPDATED',
                resourceType: 'Override',
                resourceId: String(id),
                beforeJson: JSON.stringify(existing),
                afterJson: JSON.stringify(updated),
            },
        });
        return updated;
    }
    async deleteOverride(id, req, target) {
        const masjidId = this.tenant(req, target);
        const existing = await this.overrides.softDeleteOverride(id, masjidId);
        await this.prisma.auditLog.create({
            data: {
                actorId: req.principal.actorId,
                actorRole: req.principal.role,
                masjidId,
                action: 'OVERRIDE_DELETED',
                resourceType: 'Override',
                resourceId: String(id),
                beforeJson: JSON.stringify(existing),
            },
        });
        return { deleted: true };
    }
    async getIqama(req, id) {
        const masjidId = this.tenant(req, id);
        await this.requireMasjid(masjidId);
        return this.iqama.getConfig(masjidId);
    }
    getIqamaCatalog() {
        return this.iqama.getCatalog();
    }
    async previewIqama(dto, req, id) {
        const masjidId = this.tenant(req, id);
        await this.requireMasjid(masjidId);
        return this.iqama.preview(dto, masjidId);
    }
    async saveIqama(dto, req, id) {
        const tenant = this.tenant(req, id);
        await this.requireMasjid(tenant);
        const version = await this.iqama.createVersion(dto, req.principal.email, tenant);
        await this.prisma.auditLog.create({
            data: {
                actorId: req.principal.actorId,
                actorRole: req.principal.role,
                masjidId: tenant,
                action: 'IQAMA_RULE_VERSION_CREATED',
                resourceType: 'IqamaRuleVersion',
                resourceId: String(version.id),
                afterJson: JSON.stringify({
                    effectiveFrom: version.effectiveFrom,
                    reason: version.reason,
                }),
            },
        });
        return version;
    }
    async getEid(req, id) {
        const masjidId = this.tenant(req, id);
        const masjid = await this.requireMasjid(masjidId);
        const today = (0, dayjs_1.default)().tz(masjid.timezone).format('YYYY-MM-DD');
        return this.calendar.getEidPrayers(today, true, masjidId, masjid.timezone);
    }
    async saveEid(dto, req, id) {
        const masjidId = this.tenant(req, id);
        await this.requireMasjid(masjidId);
        if (!Array.isArray(dto.prayers) ||
            dto.prayers.length < 1 ||
            dto.prayers.length > 8 ||
            dto.prayers.some((p) => !p.label || !/^([01]\d|2[0-3]):[0-5]\d$/.test(p.time))) {
            throw new common_1.BadRequestException('Invalid Eid prayer slots');
        }
        await this.calendar.upsertSpecialPrayer(dto.type, dto.hijriYear, dto.date, dto.prayers, masjidId);
        await this.scheduleBuilder.invalidateCache(dto.date, dto.date, masjidId);
        await this.prisma.auditLog.create({
            data: {
                actorId: req.principal.actorId,
                actorRole: req.principal.role,
                masjidId,
                action: 'EID_PRAYERS_UPDATED',
                resourceType: 'SpecialPrayer',
                resourceId: `${dto.hijriYear}:${dto.type}`,
                afterJson: JSON.stringify({ date: dto.date, prayers: dto.prayers }),
            },
        });
        return { saved: true };
    }
    async getQiyam(req, id) {
        const masjidId = this.tenant(req, id);
        const masjid = await this.requireMasjid(masjidId);
        const hijriYear = (await this.calendar.getStatus(masjid.timezone))
            .hijriYear;
        return this.qiyam.getForYear(hijriYear, masjidId);
    }
    async saveQiyam(dto, req, id) {
        const masjidId = this.tenant(req, id);
        await this.requireMasjid(masjidId);
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(dto.start_time)) {
            throw new common_1.BadRequestException('start_time must be HH:mm');
        }
        await this.qiyam.upsert(dto.hijriYear, dto.start_time, masjidId);
        await this.scheduleBuilder.invalidateCache(undefined, undefined, masjidId);
        await this.prisma.auditLog.create({
            data: {
                actorId: req.principal.actorId,
                actorRole: req.principal.role,
                masjidId,
                action: 'QIYAM_UPDATED',
                resourceType: 'QiyamConfig',
                resourceId: String(dto.hijriYear),
                afterJson: JSON.stringify({ start_time: dto.start_time }),
            },
        });
        return { saved: true };
    }
    async getAdminSchedule(date, req, id) {
        const masjidId = this.tenant(req, id);
        const masjid = await this.requireMasjid(masjidId);
        const targetDate = date && /^\d{4}-\d{2}-\d{2}$/.test(date)
            ? date
            : (0, dayjs_1.default)().tz(masjid.timezone).format('YYYY-MM-DD');
        const schedules = await this.scheduleBuilder.getMonth(targetDate.slice(0, 7), masjidId);
        const match = schedules.find((s) => s.date === targetDate);
        if (!match)
            throw new common_1.NotFoundException(`No schedule for ${targetDate}`);
        return match;
    }
    async getHijriStatus(req, id) {
        const masjidId = this.tenant(req, id);
        const masjid = await this.requireMasjid(masjidId);
        return this.calendar.getStatus(masjid.timezone);
    }
    async submitHijriOverride(dto, req, id) {
        const masjidId = req.principal?.role === 'PLATFORM_ADMIN' && id && /^\d+$/.test(id)
            ? Number(id)
            : (req.principal?.masjidId ?? 1);
        await this.calendar.submitOverride(dto, masjidId);
        await this.scheduleBuilder.invalidateCache(undefined, undefined, 0);
        await this.prisma.auditLog.create({
            data: {
                actorId: req.principal.actorId,
                actorRole: req.principal.role,
                masjidId: null,
                action: 'HIJRI_OVERRIDE_SUBMITTED',
                resourceType: 'CalendarOverride',
                resourceId: `${dto.hijriYear}:${dto.hijriMonth}`,
                afterJson: JSON.stringify({ length: dto.length }),
            },
        });
        return { saved: true };
    }
    async deleteHijriOverride(req, id) {
        const masjidId = req.principal?.role === 'PLATFORM_ADMIN' && id && /^\d+$/.test(id)
            ? Number(id)
            : (req.principal?.masjidId ?? 1);
        const masjid = await this.prisma.masjid.findUnique({
            where: { id: masjidId },
            select: { timezone: true },
        });
        const tz = masjid?.timezone ?? 'America/Vancouver';
        const { year: hijriYear, month: hijriMonth } = (0, hijri_utils_1.getHijriComponents)((0, dayjs_1.default)().tz(tz));
        await this.calendar.deleteCalendarOverride(hijriYear, hijriMonth);
        await this.scheduleBuilder.invalidateCache(undefined, undefined, 0);
        await this.prisma.auditLog.create({
            data: {
                actorId: req.principal.actorId,
                actorRole: req.principal.role,
                masjidId: null,
                action: 'HIJRI_OVERRIDE_DELETED',
                resourceType: 'CalendarOverride',
                resourceId: `${hijriYear}:${hijriMonth}`,
            },
        });
    }
    getAdhanReadOnly() {
        return this.adhan.getConfig();
    }
    getAdhanCatalog() {
        return this.adhan.getCatalog();
    }
    previewAdhan(dto) {
        return this.adhan.preview(dto);
    }
    createAdhanVersion(dto, req) {
        return this.adhan.createVersion(dto, req.principal.email);
    }
    createAdhanPeriod(dto, req) {
        return this.adhan.createPeriod(dto, req.principal.email);
    }
    updateAdhanPeriod(id, dto) {
        return this.adhan.updatePeriod(id, dto);
    }
    deleteAdhanPeriod(id, previewId) {
        return this.adhan.deletePeriod(id, previewId);
    }
};
exports.PartnerAdminController = PartnerAdminController;
__decorate([
    (0, common_1.Get)('masjid'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Headers)('x-masjid-id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], PartnerAdminController.prototype, "getMasjid", null);
__decorate([
    (0, permissions_decorator_1.Permissions)('masjid:profile:write'),
    (0, common_1.Patch)('masjid'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Headers)('x-masjid-id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [MasjidLocationDto, Object, String]),
    __metadata("design:returntype", Promise)
], PartnerAdminController.prototype, "updateMasjid", null);
__decorate([
    (0, permissions_decorator_1.Permissions)('masjid:profile:write'),
    (0, common_1.Post)('masjid/publish'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Headers)('x-masjid-id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], PartnerAdminController.prototype, "publishMasjid", null);
__decorate([
    (0, common_1.Get)('overrides'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Headers)('x-masjid-id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], PartnerAdminController.prototype, "listOverrides", null);
__decorate([
    (0, permissions_decorator_1.Permissions)('masjid:overrides:write'),
    (0, common_1.Post)('overrides'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Headers)('x-masjid-id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_override_dto_1.CreateOverrideDto, Object, String]),
    __metadata("design:returntype", Promise)
], PartnerAdminController.prototype, "createOverride", null);
__decorate([
    (0, permissions_decorator_1.Permissions)('masjid:overrides:write'),
    (0, common_1.Patch)('overrides/:id'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __param(3, (0, common_1.Headers)('x-masjid-id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, update_override_dto_1.UpdateOverrideDto, Object, String]),
    __metadata("design:returntype", Promise)
], PartnerAdminController.prototype, "updateOverride", null);
__decorate([
    (0, permissions_decorator_1.Permissions)('masjid:overrides:write'),
    (0, common_1.Post)('overrides/:id/delete'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Headers)('x-masjid-id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object, String]),
    __metadata("design:returntype", Promise)
], PartnerAdminController.prototype, "deleteOverride", null);
__decorate([
    (0, common_1.Get)('iqama-rules'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Headers)('x-masjid-id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], PartnerAdminController.prototype, "getIqama", null);
__decorate([
    (0, common_1.Get)('iqama-rules/catalog'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], PartnerAdminController.prototype, "getIqamaCatalog", null);
__decorate([
    (0, permissions_decorator_1.Permissions)('masjid:iqama:write'),
    (0, common_1.Post)('iqama-rules/preview'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Headers)('x-masjid-id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [preview_iqama_rules_dto_1.PreviewIqamaRulesDto, Object, String]),
    __metadata("design:returntype", Promise)
], PartnerAdminController.prototype, "previewIqama", null);
__decorate([
    (0, permissions_decorator_1.Permissions)('masjid:iqama:write'),
    (0, common_1.Put)('iqama-rules/base'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Headers)('x-masjid-id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_iqama_rules_version_dto_1.CreateIqamaRulesVersionDto, Object, String]),
    __metadata("design:returntype", Promise)
], PartnerAdminController.prototype, "saveIqama", null);
__decorate([
    (0, common_1.Get)('eid-prayers'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Headers)('x-masjid-id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], PartnerAdminController.prototype, "getEid", null);
__decorate([
    (0, permissions_decorator_1.Permissions)('masjid:overrides:write'),
    (0, common_1.Post)('eid-prayers'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Headers)('x-masjid-id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [EidPrayerDto, Object, String]),
    __metadata("design:returntype", Promise)
], PartnerAdminController.prototype, "saveEid", null);
__decorate([
    (0, common_1.Get)('qiyam-config'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Headers)('x-masjid-id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], PartnerAdminController.prototype, "getQiyam", null);
__decorate([
    (0, permissions_decorator_1.Permissions)('masjid:overrides:write'),
    (0, common_1.Put)('qiyam-config'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Headers)('x-masjid-id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [QiyamDto, Object, String]),
    __metadata("design:returntype", Promise)
], PartnerAdminController.prototype, "saveQiyam", null);
__decorate([
    (0, common_1.Get)('schedule'),
    __param(0, (0, common_1.Query)('date')),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Headers)('x-masjid-id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, String]),
    __metadata("design:returntype", Promise)
], PartnerAdminController.prototype, "getAdminSchedule", null);
__decorate([
    (0, common_1.Get)('hijri-calendar/status'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Headers)('x-masjid-id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], PartnerAdminController.prototype, "getHijriStatus", null);
__decorate([
    (0, permissions_decorator_1.Permissions)('platform:governance:write'),
    (0, common_1.Post)('hijri-calendar/override'),
    (0, common_1.HttpCode)(common_1.HttpStatus.CREATED),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Headers)('x-masjid-id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [submit_override_dto_1.SubmitOverrideDto, Object, String]),
    __metadata("design:returntype", Promise)
], PartnerAdminController.prototype, "submitHijriOverride", null);
__decorate([
    (0, permissions_decorator_1.Permissions)('platform:governance:write'),
    (0, common_1.Delete)('hijri-calendar/override'),
    (0, common_1.HttpCode)(common_1.HttpStatus.NO_CONTENT),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Headers)('x-masjid-id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], PartnerAdminController.prototype, "deleteHijriOverride", null);
__decorate([
    (0, common_1.Get)('adhan-config'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], PartnerAdminController.prototype, "getAdhanReadOnly", null);
__decorate([
    (0, common_1.Get)('adhan-config/catalog'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], PartnerAdminController.prototype, "getAdhanCatalog", null);
__decorate([
    (0, permissions_decorator_1.Permissions)('platform:governance:write'),
    (0, common_1.Post)('adhan-config/preview'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [dto_1.PreviewDto]),
    __metadata("design:returntype", void 0)
], PartnerAdminController.prototype, "previewAdhan", null);
__decorate([
    (0, permissions_decorator_1.Permissions)('platform:governance:write'),
    (0, common_1.Put)('adhan-config/base'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [dto_1.CreateVersionDto, Object]),
    __metadata("design:returntype", void 0)
], PartnerAdminController.prototype, "createAdhanVersion", null);
__decorate([
    (0, permissions_decorator_1.Permissions)('platform:governance:write'),
    (0, common_1.Post)('adhan-config/periods'),
    (0, common_1.HttpCode)(common_1.HttpStatus.CREATED),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [dto_1.CreatePeriodDto, Object]),
    __metadata("design:returntype", void 0)
], PartnerAdminController.prototype, "createAdhanPeriod", null);
__decorate([
    (0, permissions_decorator_1.Permissions)('platform:governance:write'),
    (0, common_1.Put)('adhan-config/periods/:id'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, dto_1.UpdatePeriodDto]),
    __metadata("design:returntype", void 0)
], PartnerAdminController.prototype, "updateAdhanPeriod", null);
__decorate([
    (0, permissions_decorator_1.Permissions)('platform:governance:write'),
    (0, common_1.Delete)('adhan-config/periods/:id'),
    (0, common_1.HttpCode)(common_1.HttpStatus.NO_CONTENT),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Query)('previewId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, String]),
    __metadata("design:returntype", void 0)
], PartnerAdminController.prototype, "deleteAdhanPeriod", null);
exports.PartnerAdminController = PartnerAdminController = __decorate([
    (0, common_1.Controller)('api/v1/partner/admin'),
    (0, common_1.UseGuards)(admin_session_guard_1.AdminSessionGuard, roles_guard_1.RolesGuard, permissions_guard_1.PermissionsGuard),
    (0, roles_decorator_1.Roles)('PLATFORM_ADMIN', 'MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService, schedule_builder_service_1.ScheduleBuilderService, override_service_1.OverrideService, iqama_rules_service_1.IqamaRulesService, calendar_override_service_1.CalendarOverrideService, qiyam_config_service_1.QiyamConfigService, adhan_config_service_1.AdhanConfigService])
], PartnerAdminController);
//# sourceMappingURL=partner-admin.controller.js.map