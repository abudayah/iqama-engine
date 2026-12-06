import type { AuthenticatedRequest } from '../auth/auth.types';
import { PlatformService } from './platform.service';
declare class ApproveAccessRequestDto {
    masjidId?: number;
    role: 'PLATFORM_ADMIN' | 'MASJID_OWNER' | 'MASJID_ADMIN' | 'MASJID_EDITOR';
    reviewNote?: string;
}
declare class RejectAccessRequestDto {
    reviewNote?: string;
}
export declare class PlatformAccessRequestsController {
    private readonly platform;
    constructor(platform: PlatformService);
    list(status?: string): Promise<{
        id: number;
        status: string;
        message: string;
        requestedMasjidId: number | null;
        requestedMasjidName: string | null;
        requestedMasjid: {
            id: number;
            name: string;
            slug: string;
        } | null;
        reviewNote: string | null;
        reviewedAt: Date | null;
        createdAt: Date;
        updatedAt: Date;
        applicant: {
            avatarUrl: string | null;
            displayName: string | null;
            email: string;
            id: number;
            isActive: boolean;
            masjidId: number | null;
            role: string;
        };
    }[]>;
    approve(id: number, dto: ApproveAccessRequestDto, req: AuthenticatedRequest): Promise<{
        id: number;
        status: string;
        message: string;
        requestedMasjidId: number | null;
        requestedMasjidName: string | null;
        requestedMasjid: {
            id: number;
            name: string;
            slug: string;
        } | null;
        reviewNote: string | null;
        reviewedAt: Date | null;
        createdAt: Date;
        updatedAt: Date;
        applicant: {
            avatarUrl: string | null;
            displayName: string | null;
            email: string;
            id: number;
            isActive: boolean;
            masjidId: number | null;
            role: string;
        };
    }>;
    reject(id: number, dto: RejectAccessRequestDto, req: AuthenticatedRequest): Promise<{
        id: number;
        status: string;
        message: string;
        requestedMasjidId: number | null;
        requestedMasjidName: string | null;
        requestedMasjid: {
            id: number;
            name: string;
            slug: string;
        } | null;
        reviewNote: string | null;
        reviewedAt: Date | null;
        createdAt: Date;
        updatedAt: Date;
        applicant: {
            avatarUrl: string | null;
            displayName: string | null;
            email: string;
            id: number;
            isActive: boolean;
            masjidId: number | null;
            role: string;
        };
    }>;
}
export {};
