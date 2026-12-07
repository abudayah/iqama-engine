import { PrismaService } from '../prisma/prisma.service';
export declare class NotificationsService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    list(adminId: number): import(".prisma/client").Prisma.PrismaPromise<{
        id: number;
        adminId: number;
        type: string;
        title: string;
        message: string;
        href: string | null;
        readAt: Date | null;
        createdAt: Date;
    }[]>;
    unreadCount(adminId: number): Promise<{
        count: number;
    }>;
    markRead(adminId: number, id: number): Promise<{
        id: number;
        adminId: number;
        type: string;
        title: string;
        message: string;
        href: string | null;
        readAt: Date | null;
        createdAt: Date;
    } | null>;
    markAllRead(adminId: number): Promise<{
        updated: number;
    }>;
    notifyPlatformAdmins(type: string, title: string, message: string, href: string): Promise<void>;
    notifyMasjidTeam(masjidId: number, actorId: number, memberEmail: string): Promise<void>;
}
