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
exports.AdminController = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const schedule_builder_service_1 = require("../schedule-builder/schedule-builder.service");
const create_override_dto_1 = require("./dto/create-override.dto");
const update_override_dto_1 = require("./dto/update-override.dto");
const api_key_guard_1 = require("../auth/api-key.guard");
const override_service_1 = require("../override/override.service");
let AdminController = class AdminController {
    prisma;
    scheduleBuilder;
    overrideService;
    constructor(prisma, scheduleBuilder, overrideService) {
        this.prisma = prisma;
        this.scheduleBuilder = scheduleBuilder;
        this.overrideService = overrideService;
    }
    async createOverride(dto) {
        await this.overrideService.assertNoOverlap(dto.prayer, new Date(dto.startDate).toISOString().slice(0, 10), new Date(dto.endDate).toISOString().slice(0, 10));
        const override = await this.prisma.override.create({
            data: {
                masjidId: 1,
                prayer: dto.prayer,
                overrideType: dto.overrideType,
                value: dto.value,
                startDate: new Date(dto.startDate),
                endDate: new Date(dto.endDate),
            },
        });
        await this.scheduleBuilder.invalidateCache(dto.startDate, dto.endDate);
        return override;
    }
    async listOverrides() {
        const overrides = await this.prisma.override.findMany({
            where: { masjidId: 1, deletedAt: null },
            orderBy: [{ startDate: 'desc' }, { prayer: 'asc' }],
        });
        return overrides;
    }
    async getOverride(id) {
        const override = await this.prisma.override.findFirst({
            where: { id, masjidId: 1, deletedAt: null },
        });
        if (!override) {
            throw new common_1.NotFoundException(`Override with ID ${id} not found`);
        }
        return override;
    }
    async updateOverride(id, dto) {
        const existing = await this.prisma.override.findFirst({
            where: { id, masjidId: 1, deletedAt: null },
        });
        if (!existing) {
            throw new common_1.NotFoundException(`Override with ID ${id} not found`);
        }
        await this.overrideService.assertNoOverlap(dto.prayer ?? existing.prayer, dto.startDate
            ? new Date(dto.startDate).toISOString().slice(0, 10)
            : existing.startDate.toISOString().slice(0, 10), dto.endDate
            ? new Date(dto.endDate).toISOString().slice(0, 10)
            : existing.endDate.toISOString().slice(0, 10), id);
        const updated = await this.prisma.override.update({
            where: { id },
            data: {
                ...(dto.prayer && { prayer: dto.prayer }),
                ...(dto.overrideType && { overrideType: dto.overrideType }),
                ...(dto.value && { value: dto.value }),
                ...(dto.startDate && { startDate: new Date(dto.startDate) }),
                ...(dto.endDate && { endDate: new Date(dto.endDate) }),
            },
        });
        const oldStart = existing.startDate.toISOString().split('T')[0];
        const oldEnd = existing.endDate.toISOString().split('T')[0];
        await this.scheduleBuilder.invalidateCache(oldStart, oldEnd);
        if (dto.startDate || dto.endDate) {
            const newStart = dto.startDate || oldStart;
            const newEnd = dto.endDate || oldEnd;
            await this.scheduleBuilder.invalidateCache(newStart, newEnd);
        }
        return updated;
    }
    async deleteOverride(id) {
        const existing = await this.prisma.override.findFirst({
            where: { id, masjidId: 1, deletedAt: null },
        });
        if (!existing) {
            throw new common_1.NotFoundException(`Override with ID ${id} not found`);
        }
        await this.prisma.override.update({
            where: { id },
            data: { deletedAt: new Date() },
        });
        const startDate = existing.startDate.toISOString().split('T')[0];
        const endDate = existing.endDate.toISOString().split('T')[0];
        await this.scheduleBuilder.invalidateCache(startDate, endDate);
    }
    async clearCache() {
        await this.scheduleBuilder.invalidateCache(undefined, undefined, 0);
    }
    async clearAllOverrides() {
        await this.prisma.override.updateMany({
            where: { masjidId: 1, deletedAt: null },
            data: { deletedAt: new Date() },
        });
        await this.scheduleBuilder.invalidateCache(undefined, undefined, 1);
    }
};
exports.AdminController = AdminController;
__decorate([
    (0, common_1.Post)('overrides'),
    (0, common_1.HttpCode)(common_1.HttpStatus.CREATED),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_override_dto_1.CreateOverrideDto]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "createOverride", null);
__decorate([
    (0, common_1.Get)('overrides'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "listOverrides", null);
__decorate([
    (0, common_1.Get)('overrides/:id'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "getOverride", null);
__decorate([
    (0, common_1.Patch)('overrides/:id'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, update_override_dto_1.UpdateOverrideDto]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "updateOverride", null);
__decorate([
    (0, common_1.Delete)('overrides/:id'),
    (0, common_1.HttpCode)(common_1.HttpStatus.NO_CONTENT),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "deleteOverride", null);
__decorate([
    (0, common_1.Delete)('cache'),
    (0, common_1.HttpCode)(common_1.HttpStatus.NO_CONTENT),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "clearCache", null);
__decorate([
    (0, common_1.Delete)('overrides'),
    (0, common_1.HttpCode)(common_1.HttpStatus.NO_CONTENT),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "clearAllOverrides", null);
exports.AdminController = AdminController = __decorate([
    (0, common_1.Controller)('api/v1/admin'),
    (0, common_1.UseGuards)(api_key_guard_1.ApiKeyGuard),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService, schedule_builder_service_1.ScheduleBuilderService, override_service_1.OverrideService])
], AdminController);
//# sourceMappingURL=admin.controller.js.map