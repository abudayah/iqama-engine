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
    return {
      count: await this.prisma.notification.count({
        where: { adminId, readAt: null },
      }),
    };
  }

  async markRead(adminId: number, id: number) {
    const result = await this.prisma.notification.updateMany({
      where: { id, adminId, readAt: null },
      data: { readAt: new Date() },
    });
    if (!result.count) {
      const existing = await this.prisma.notification.findFirst({
        where: { id, adminId },
      });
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

  async notifyPlatformAdmins(
    type: string,
    title: string,
    message: string,
    href: string,
  ) {
    const admins = await this.prisma.adminAccount.findMany({
      where: { role: 'PLATFORM_ADMIN', isActive: true },
      select: { id: true },
    });
    if (!admins.length) return;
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

  async notifyMasjidTeam(
    masjidId: number,
    actorId: number,
    memberEmail: string,
  ) {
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
    if (!admins.length) return;
    const masjidLabel = masjid?.name ?? `Masjid #${masjidId}`;
    await this.prisma.notification.createMany({
      data: admins.map(({ id, role }) => ({
        adminId: id,
        type: 'TEAM_MEMBER_ADDED',
        title: 'New team member',
        message:
          role === 'PLATFORM_ADMIN'
            ? `${memberEmail} was added to ${masjidLabel}.`
            : `${memberEmail} was added to your masjid team.`,
        href: role === 'PLATFORM_ADMIN' ? '/admin/platform' : '/admin/staff',
      })),
    });
  }
}
