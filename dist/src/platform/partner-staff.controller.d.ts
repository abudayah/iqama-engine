import type { AuthenticatedRequest } from '../auth/auth.types';
import { PlatformService } from './platform.service';
import { NotificationsService } from './notifications.service';
declare class CreateStaffDto {
    email: string;
    password: string;
    role?: 'MASJID_OWNER' | 'MASJID_ADMIN' | 'MASJID_EDITOR';
}
declare class UpdateStaffDto {
    password?: string;
    isActive?: boolean;
    role?: 'MASJID_OWNER' | 'MASJID_ADMIN' | 'MASJID_EDITOR';
}
export declare class PartnerStaffController {
    private readonly platform;
    private readonly notifications;
    constructor(platform: PlatformService, notifications: NotificationsService);
    private tenant;
    list(req: AuthenticatedRequest, headerId?: string): Promise<{
        createdAt: Date;
        displayName: string | null;
        email: string;
        id: number;
        isActive: boolean;
        lastLoginAt: Date | null;
        role: string;
    }[]>;
    create(dto: CreateStaffDto, req: AuthenticatedRequest, headerId?: string): Promise<{
        id: any;
        email: any;
        role: any;
        masjidId: number;
    }>;
    update(adminId: number, dto: UpdateStaffDto, req: AuthenticatedRequest, headerId?: string): Promise<{
        id: number;
        email: string;
        role: string;
        isActive: boolean;
    }>;
}
export {};
