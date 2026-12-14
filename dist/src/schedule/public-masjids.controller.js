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
exports.PublicMasjidsController = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
let PublicMasjidsController = class PublicMasjidsController {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async listPublicMasjids() {
        const masjids = await this.prisma.masjid.findMany({
            where: { isActive: true, status: 'ACTIVE' },
            select: {
                id: true,
                name: true,
                slug: true,
                address: true,
                websiteUrl: true,
                latitude: true,
                longitude: true,
                timezone: true,
                logoUrl: true,
                themeColor: true,
            },
            orderBy: [{ id: 'asc' }],
        });
        return masjids.map((m) => ({
            ...m,
            isDefault: m.id === 1,
        }));
    }
};
exports.PublicMasjidsController = PublicMasjidsController;
__decorate([
    (0, common_1.Get)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], PublicMasjidsController.prototype, "listPublicMasjids", null);
exports.PublicMasjidsController = PublicMasjidsController = __decorate([
    (0, common_1.Controller)('api/v1/masjids'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], PublicMasjidsController);
//# sourceMappingURL=public-masjids.controller.js.map