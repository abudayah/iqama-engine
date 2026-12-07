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
exports.NotificationsService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
let NotificationsService = class NotificationsService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    list(adminId) {
        return this.prisma.notification.findMany({
            where: { adminId },
            orderBy: { createdAt: 'desc' },
            take: 50,
        });
    }
    async unreadCount(adminId) {
        return {
            count: await this.prisma.notification.count({
                where: { adminId, readAt: null },
            }),
        };
    }
    async markRead(adminId, id) {
        const result = await this.prisma.notification.updateMany({
            where: { id, adminId, readAt: null },
            data: { readAt: new Date() },
        });
        if (!result.count) {
            const existing = await this.prisma.notification.findFirst({
                where: { id, adminId },
            });
            if (!existing)
                throw new common_1.NotFoundException('Notification not found');
        }
        return this.prisma.notification.findFirst({ where: { id, adminId } });
    }
    async markAllRead(adminId) {
        const result = await this.prisma.notification.updateMany({
            where: { adminId, readAt: null },
            data: { readAt: new Date() },
        });
        return { updated: result.count };
    }
    async notifyPlatformAdmins(type, title, message, href) {
        const admins = await this.prisma.adminAccount.findMany({
            where: { role: 'PLATFORM_ADMIN', isActive: true },
            select: { id: true },
        });
        if (!admins.length)
            return;
        await this.prisma.notification.createMany({
            data: admins.map(({ id }) => ({
                adminId: id,
                type,
                title,
                message,
                href,
            })),
        });
    }
    async notifyMasjidTeam(masjidId, actorId, memberEmail) {
        const [masjid, admins] = await Promise.all([
            this.prisma.masjid.findUnique({
                where: { id: masjidId },
                select: { name: true },
            }),
            this.prisma.adminAccount.findMany({
                where: {
                    isActive: true,
                    id: { not: actorId },
                    OR: [
                        {
                            masjidId,
                            role: { in: ['MASJID_OWNER', 'MASJID_ADMIN'] },
                        },
                        {
                            role: 'PLATFORM_ADMIN',
                        },
                    ],
                },
                select: { id: true, role: true },
            }),
        ]);
        if (!admins.length)
            return;
        const masjidLabel = masjid?.name ?? `Masjid #${masjidId}`;
        await this.prisma.notification.createMany({
            data: admins.map(({ id, role }) => ({
                adminId: id,
                type: 'TEAM_MEMBER_ADDED',
                title: 'New team member',
                message: role === 'PLATFORM_ADMIN'
                    ? `${memberEmail} was added to ${masjidLabel}.`
                    : `${memberEmail} was added to your masjid team.`,
                href: role === 'PLATFORM_ADMIN' ? '/admin/platform' : '/admin/staff',
            })),
        });
    }
};
exports.NotificationsService = NotificationsService;
exports.NotificationsService = NotificationsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], NotificationsService);
//# sourceMappingURL=notifications.service.js.map