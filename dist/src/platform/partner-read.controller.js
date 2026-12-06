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
exports.PartnerReadController = void 0;
const common_1 = require("@nestjs/common");
const partner_api_key_guard_1 = require("../auth/partner-api-key.guard");
const partner_scopes_decorator_1 = require("../auth/partner-scopes.decorator");
const calendar_override_service_1 = require("../hijri-calendar/calendar-override.service");
const qiyam_config_service_1 = require("../hijri-calendar/qiyam-config.service");
const adhan_config_service_1 = require("../adhan-config/adhan-config.service");
const prisma_service_1 = require("../prisma/prisma.service");
const hijri_utils_1 = require("../hijri-calendar/hijri-utils");
const dayjs_1 = __importDefault(require("../dayjs"));
let PartnerReadController = class PartnerReadController {
    prisma;
    calendar;
    qiyam;
    adhan;
    constructor(prisma, calendar, qiyam, adhan) {
        this.prisma = prisma;
        this.calendar = calendar;
        this.qiyam = qiyam;
        this.adhan = adhan;
    }
    async requireMasjid(req) {
        const masjid = await this.prisma.masjid.findUnique({
            where: { id: req.principal.masjidId },
        });
        if (!masjid)
            throw new common_1.NotFoundException('Masjid not found');
        return masjid;
    }
    getAdhan() {
        return this.adhan.getConfig();
    }
    async getHijri(req) {
        const masjid = await this.requireMasjid(req);
        return this.calendar.getStatus(masjid.timezone);
    }
    async getEid(req, date) {
        const masjid = await this.requireMasjid(req);
        const today = date && /^\d{4}-\d{2}-\d{2}$/.test(date)
            ? date
            : (0, dayjs_1.default)().tz(masjid.timezone).format('YYYY-MM-DD');
        return this.calendar.getEidPrayers(today, false, masjid.id, masjid.timezone);
    }
    async getQiyam(req) {
        const masjid = await this.requireMasjid(req);
        const hijriYear = (0, hijri_utils_1.getHijriComponents)((0, dayjs_1.default)().tz(masjid.timezone)).year;
        return this.qiyam.getForYear(hijriYear, masjid.id);
    }
};
exports.PartnerReadController = PartnerReadController;
__decorate([
    (0, common_1.Get)('governance/adhan-config'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], PartnerReadController.prototype, "getAdhan", null);
__decorate([
    (0, common_1.Get)('governance/hijri-calendar'),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], PartnerReadController.prototype, "getHijri", null);
__decorate([
    (0, common_1.Get)('hijri-calendar/eid-prayers'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('date')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], PartnerReadController.prototype, "getEid", null);
__decorate([
    (0, common_1.Get)('hijri-calendar/qiyam-config'),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], PartnerReadController.prototype, "getQiyam", null);
exports.PartnerReadController = PartnerReadController = __decorate([
    (0, common_1.Controller)('api/v1/partner'),
    (0, common_1.UseGuards)(partner_api_key_guard_1.PartnerApiKeyGuard),
    (0, partner_scopes_decorator_1.PartnerScopes)('hijri:read'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService, calendar_override_service_1.CalendarOverrideService, qiyam_config_service_1.QiyamConfigService, adhan_config_service_1.AdhanConfigService])
], PartnerReadController);
//# sourceMappingURL=partner-read.controller.js.map