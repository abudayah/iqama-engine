import type { AuthenticatedRequest } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from './notifications.service';
declare class CreateMasjidRequestDto {
    masjidName: string;
    address: string;
    adminEmail: string;
}
declare class ReviewMasjidRequestDto {
    reviewNote: string;
}
export declare class MasjidOnboardingRequestsController {
    private readonly prisma;
    private readonly notifications;
    constructor(prisma: PrismaService, notifications: NotificationsService);
    create(dto: CreateMasjidRequestDto): Promise<{
        createdAt: Date;
        id: number;
        status: string;
    }>;
}
export declare class PlatformMasjidOnboardingRequestsController {
    private readonly prisma;
    constructor(prisma: PrismaService);
    list(): import(".prisma/client").Prisma.PrismaPromise<{
        id: number;
        masjidName: string;
        address: string;
        adminEmail: string;
        status: string;
        reviewedBy: number | null;
        reviewedAt: Date | null;
        reviewNote: string | null;
        createdAt: Date;
        updatedAt: Date;
    }[]>;
    review(id: number, dto: ReviewMasjidRequestDto, req: AuthenticatedRequest): Promise<{
        id: number;
        masjidName: string;
        address: string;
        adminEmail: string;
        status: string;
        reviewedBy: number | null;
        reviewedAt: Date | null;
        reviewNote: string | null;
        createdAt: Date;
        updatedAt: Date;
    }>;
}
export declare class NotificationsController {
    private readonly notifications;
    constructor(notifications: NotificationsService);
    list(req: AuthenticatedRequest): import(".prisma/client").Prisma.PrismaPromise<{
        id: number;
        adminId: number;
        type: string;
        title: string;
        message: string;
        href: string | null;
        readAt: Date | null;
        createdAt: Date;
    }[]>;
    unreadCount(req: AuthenticatedRequest): Promise<{
        count: number;
    }>;
    markRead(req: AuthenticatedRequest, id: number): Promise<{
        id: number;
        adminId: number;
        type: string;
        title: string;
        message: string;
        href: string | null;
        readAt: Date | null;
        createdAt: Date;
    } | null>;
    markAllRead(req: AuthenticatedRequest): Promise<{
        updated: number;
    }>;
}
export {};
