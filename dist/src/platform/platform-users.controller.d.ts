import { PlatformService } from './platform.service';
import type { AuthenticatedRequest } from '../auth/auth.types';
export declare class PlatformUsersController {
    private readonly platform;
    constructor(platform: PlatformService);
    listAll(): Promise<{
        createdAt: Date;
        displayName: string | null;
        email: string;
        id: number;
        isActive: boolean;
        lastLoginAt: Date | null;
        masjid: {
            id: number;
            name: string;
            slug: string;
        } | null;
        masjidId: number | null;
        role: string;
    }[]>;
    deleteUser(userId: number, req: AuthenticatedRequest): Promise<{
        deleted: boolean;
        id: number;
        email: string;
    }>;
}
