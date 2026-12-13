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
exports.ScheduleController = void 0;
const common_1 = require("@nestjs/common");
const partner_api_key_guard_1 = require("../auth/partner-api-key.guard");
const auth_service_1 = require("../auth/auth.service");
const auth_crypto_1 = require("../auth/auth.crypto");
const partner_scopes_decorator_1 = require("../auth/partner-scopes.decorator");
const schedule_service_1 = require("./schedule.service");
const schedule_query_dto_1 = require("./dto/schedule-query.dto");
const dayjs_1 = __importDefault(require("../dayjs"));
const prisma_service_1 = require("../prisma/prisma.service");
const MAX_RANGE_DAYS = 366;
let ScheduleController = class ScheduleController {
    scheduleService;
    prisma;
    authService;
    constructor(scheduleService, prisma, authService) {
        this.scheduleService = scheduleService;
        this.prisma = prisma;
        this.authService = authService;
    }
    async resolvePublicMasjidId(slug, req) {
        const masjid = slug
            ? await this.prisma.masjid.findUnique({ where: { slug } })
            : await this.prisma.masjid.findUnique({ where: { id: 1 } });
        if (!masjid || !masjid.isActive || masjid.status === 'SUSPENDED') {
            throw new common_1.NotFoundException('Schedule not found');
        }
        if (masjid.status === 'PENDING_APPROVAL') {
            const token = (0, auth_crypto_1.parseCookie)(req?.headers?.cookie, 'iqama_session');
            const session = token && this.authService
                ? await this.authService.authenticateSession(token)
                : null;
            const canPreview = session &&
                (session.role === 'PLATFORM_ADMIN' || session.masjidId === masjid.id);
            if (!canPreview) {
                throw new common_1.NotFoundException('Schedule not found');
            }
        }
        else if (masjid.status !== 'ACTIVE') {
            throw new common_1.NotFoundException('Schedule not found');
        }
        return slug ? masjid.id : undefined;
    }
    async getSchedule(query, req) {
        const masjidId = await this.resolvePublicMasjidId(query.masjid, req);
        const { date, start_date, end_date } = query;
        if (date && (start_date || end_date)) {
            throw new common_1.BadRequestException("Cannot use 'date' together with 'start_date' or 'end_date'");
        }
        if ((start_date && !end_date) || (!start_date && end_date)) {
            throw new common_1.BadRequestException("'start_date' and 'end_date' must be provided together");
        }
        if (!date && !start_date && !end_date) {
            throw new common_1.BadRequestException("Provide either 'date' or both 'start_date' and 'end_date'");
        }
        if (start_date && end_date && start_date > end_date) {
            throw new common_1.BadRequestException("'start_date' must not be after 'end_date'");
        }
        if (start_date && end_date) {
            const rangeDays = (0, dayjs_1.default)(end_date).diff((0, dayjs_1.default)(start_date), 'day') + 1;
            if (rangeDays > MAX_RANGE_DAYS) {
                throw new common_1.BadRequestException(`Date range must not exceed ${MAX_RANGE_DAYS} days (requested ${rangeDays})`);
            }
        }
        if (date) {
            return masjidId !== undefined
                ? this.scheduleService.getScheduleForDate(date, masjidId)
                : this.scheduleService.getScheduleForDate(date);
        }
        return masjidId !== undefined
            ? this.scheduleService.getScheduleForRange(start_date, end_date, masjidId)
            : this.scheduleService.getScheduleForRange(start_date, end_date);
    }
    async getPartnerSchedule(query, req) {
        const masjidId = req.principal?.masjidId;
        if (!masjidId)
            throw new common_1.BadRequestException('API key has no masjid context');
        const { date, start_date, end_date } = query;
        if (date && (start_date || end_date))
            throw new common_1.BadRequestException("Cannot use 'date' together with 'start_date' or 'end_date'");
        if ((start_date && !end_date) || (!start_date && end_date))
            throw new common_1.BadRequestException("'start_date' and 'end_date' must be provided together");
        if (!date && !start_date && !end_date)
            throw new common_1.BadRequestException("Provide either 'date' or both 'start_date' and 'end_date'");
        if (start_date && end_date && start_date > end_date)
            throw new common_1.BadRequestException("'start_date' must not be after 'end_date'");
        if (start_date && end_date) {
            const rangeDays = (0, dayjs_1.default)(end_date).diff((0, dayjs_1.default)(start_date), 'day') + 1;
            if (rangeDays > MAX_RANGE_DAYS)
                throw new common_1.BadRequestException(`Date range must not exceed ${MAX_RANGE_DAYS} days (requested ${rangeDays})`);
        }
        if (date)
            return this.scheduleService.getScheduleForDate(date, masjidId);
        return this.scheduleService.getScheduleForRange(start_date, end_date, masjidId);
    }
};
exports.ScheduleController = ScheduleController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Query)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [schedule_query_dto_1.ScheduleQueryDto, Object]),
    __metadata("design:returntype", Promise)
], ScheduleController.prototype, "getSchedule", null);
__decorate([
    (0, common_1.Get)('partner'),
    (0, partner_scopes_decorator_1.PartnerScopes)('schedule:read'),
    (0, common_1.UseGuards)(partner_api_key_guard_1.PartnerApiKeyGuard),
    __param(0, (0, common_1.Query)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [schedule_query_dto_1.ScheduleQueryDto, Object]),
    __metadata("design:returntype", Promise)
], ScheduleController.prototype, "getPartnerSchedule", null);
exports.ScheduleController = ScheduleController = __decorate([
    (0, common_1.Controller)('api/v1/schedule'),
    __param(2, (0, common_1.Optional)()),
    __metadata("design:paramtypes", [schedule_service_1.ScheduleService, prisma_service_1.PrismaService, auth_service_1.AuthService])
], ScheduleController);
//# sourceMappingURL=schedule.controller.js.map