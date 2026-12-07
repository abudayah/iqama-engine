import type { AuthenticatedRequest } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../platform/notifications.service';
declare class CreateMasjidOnboardingDto {
    name: string;
    slug: string;
    address?: string;
    latitude: number;
    longitude: number;
    timezone: string;
    themeColor?: string;
}
declare class CreateAccessRequestDto {
    masjidId?: number;
    requestedMasjidName?: string;
    message: string;
}
export declare class OnboardingController {
    private readonly prisma;
    private readonly notifications;
    constructor(prisma: PrismaService, notifications: NotificationsService);
    private assertPendingUser;
    listAvailableMasjids(req: AuthenticatedRequest): Promise<{
        address: string | null;
        id: number;
        name: string;
        slug: string;
    }[]>;
    getMyAccessRequest(req: AuthenticatedRequest): Promise<{
        request: ({
            requestedMasjid: {
                id: number;
                name: string;
                slug: string;
            } | null;
        } & {
            id: number;
            adminAccountId: number;
            requestedMasjidId: number | null;
            requestedMasjidName: string | null;
            message: string;
            status: string;
            reviewedBy: number | null;
            reviewedAt: Date | null;
            reviewNote: string | null;
            createdAt: Date;
            updatedAt: Date;
        }) | null;
    }>;
    submitAccessRequest(dto: CreateAccessRequestDto, req: AuthenticatedRequest): Promise<{
        request: {
            requestedMasjid: {
                id: number;
                name: string;
                slug: string;
            } | null;
        } & {
            id: number;
            adminAccountId: number;
            requestedMasjidId: number | null;
            requestedMasjidName: string | null;
            message: string;
            status: string;
            reviewedBy: number | null;
            reviewedAt: Date | null;
            reviewNote: string | null;
            createdAt: Date;
            updatedAt: Date;
        };
    }>;
    createMasjid(dto: CreateMasjidOnboardingDto, req: AuthenticatedRequest): Promise<{
        masjid: {
            id: number;
            slug: string;
            name: string;
            address: string | null;
            latitude: number;
            longitude: number;
            timezone: string;
            themeColor: string | null;
            status: string;
            logoKey: string | null;
            logoUrl: string | null;
            logoMimeType: string | null;
            logoUpdatedAt: Date | null;
            isActive: boolean;
            createdAt: Date;
            updatedAt: Date;
        };
        status: string;
        approvalRequired: boolean;
    }>;
}
export {};
