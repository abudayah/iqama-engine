import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  list(adminId: number) {
    return this.prisma.notification.findMany({
      where: { adminId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async unreadCount(adminId: number) {
    return { count: await this.prisma.notification.count({ where: { adminId, readAt: null } }) };
  }

  async markRead(adminId: number, id: number) {
    const result = await this.prisma.notification.updateMany({
      where: { id, adminId, readAt: null },
      data: { readAt: new Date() },
    });
    if (!result.count) {
      const existing = await this.prisma.notification.findFirst({ where: { id, adminId } });
      if (!existing) throw new NotFoundException('Notification not found');
    }
    return this.prisma.notification.findFirst({ where: { id, adminId } });
  }

  async markAllRead(adminId: number) {
    const result = await this.prisma.notification.updateMany({
      where: { adminId, readAt: null },
      data: { readAt: new Date() },
    });
    return { updated: result.count };
  }

  async notifyPlatformAdmins(type: string, title: string, message: string, href: string) {
    const admins = await this.prisma.adminAccount.findMany({
      where: { role: 'PLATFORM_ADMIN', isActive: true },
      select: { id: true },
    });
    if (!admins.length) return;
    await this.prisma.notification.createMany({
      data: admins.map(({ id }) => ({ adminId: id, type, title, message, href })),
    });
  }

  async notifyMasjidTeam(masjidId: number, actorId: number, memberEmail: string) {
    const admins = await this.prisma.adminAccount.findMany({
      where: {
        masjidId,
        isActive: true,
        id: { not: actorId },
        role: { in: ['MASJID_OWNER', 'MASJID_ADMIN'] },
      },
      select: { id: true },
    });
    if (!admins.length) return;
    await this.prisma.notification.createMany({
      data: admins.map(({ id }) => ({
        adminId: id,
        type: 'TEAM_MEMBER_ADDED',
        title: 'New team member',
        message: `${memberEmail} was added to your masjid team.`,
        href: '/admin/staff',
      })),
    });
  }
}
