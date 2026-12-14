import type { AuthenticatedRequest } from '../auth/auth.types';
import { PlatformService } from './platform.service';
import { NotificationsService } from './notifications.service';
declare class ProvisionMasjidDto {
    name: string;
    slug: string;
    address?: string;
    websiteUrl?: string | null;
    latitude: number;
    longitude: number;
    timezone: string;
    themeColor?: string;
    adminEmail?: string;
    adminPassword?: string;
    apiKeyName?: string;
}
declare class CreateAdminDto {
    email: string;
    password: string;
    role?: 'MASJID_OWNER' | 'MASJID_ADMIN' | 'MASJID_EDITOR';
}
declare class CreateCredentialDto {
    name: string;
    scopes?: string[];
}
declare class UpdateAdminDto {
    password?: string;
    isActive?: boolean;
    role?: 'MASJID_OWNER' | 'MASJID_ADMIN' | 'MASJID_EDITOR';
}
declare class UpdateMasjidDto {
    name?: string;
    address?: string;
    websiteUrl?: string | null;
    latitude?: number;
    longitude?: number;
    timezone?: string;
    themeColor?: string;
    isActive?: boolean;
    status?: string;
}
export declare class PlatformController {
    private readonly platform;
    private readonly notifications;
    constructor(platform: PlatformService, notifications: NotificationsService);
    provision(dto: ProvisionMasjidDto, req: AuthenticatedRequest): Promise<{
        masjid: {
            id: number;
            slug: string;
            name: string;
            address: string | null;
            websiteUrl: string | null;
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
        admin?: {
            id: number;
            email: string;
        } | undefined;
        apiCredential: {
            id: number;
            name: string;
            keyPrefix: string;
            key: string;
        };
    }>;
    list(): import(".prisma/client").Prisma.PrismaPromise<{
        _count: {
            admins: number;
            apiCredentials: number;
        };
        address: string | null;
        createdAt: Date;
        id: number;
        isActive: boolean;
        latitude: number;
        logoUpdatedAt: Date | null;
        logoUrl: string | null;
        longitude: number;
        name: string;
        slug: string;
        status: string;
        themeColor: string | null;
        timezone: string;
        updatedAt: Date;
        websiteUrl: string | null;
    }[]>;
    update(id: number, dto: UpdateMasjidDto, req: AuthenticatedRequest): Promise<{
        id: number;
        slug: string;
        name: string;
        address: string | null;
        websiteUrl: string | null;
        latitude: number;
        longitude: number;
        timezone: string;
        themeColor: string | null;
        status: string;
        logoUrl: string | null;
        logoMimeType: string | null;
        logoUpdatedAt: Date | null;
        isActive: boolean;
        createdAt: Date;
        updatedAt: Date;
    }>;
    deleteMasjid(id: number, req: AuthenticatedRequest): Promise<{
        deleted: boolean;
        id: number;
        slug: string;
        name: string;
    }>;
    deleteMasjidAdmin(id: number, adminId: number, req: AuthenticatedRequest): Promise<{
        deleted: boolean;
        id: number;
        email: string;
    }>;
    listAdmins(id: number): Promise<{
        createdAt: Date;
        displayName: string | null;
        email: string;
        id: number;
        isActive: boolean;
        lastLoginAt: Date | null;
        role: string;
    }[]>;
    updateAdmin(id: number, adminId: number, dto: UpdateAdminDto, req: AuthenticatedRequest): Promise<{
        id: number;
        email: string;
        role: string;
        isActive: boolean;
    }>;
    createAdmin(id: number, dto: CreateAdminDto, req: AuthenticatedRequest): Promise<{
        id: any;
        email: any;
        role: any;
        masjidId: number;
    }>;
    listCredentials(id: number): Promise<{
        createdAt: Date;
        expiresAt: Date | null;
        id: number;
        keyPrefix: string;
        lastUsedAt: Date | null;
        name: string;
        revokedAt: Date | null;
        scopes: string;
    }[]>;
    createCredential(id: number, dto: CreateCredentialDto, req: AuthenticatedRequest): Promise<{
        id: number;
        name: string;
        keyPrefix: string;
        scopes: string[];
        key: string;
    }>;
    revokeCredential(id: number, credentialId: number, req: AuthenticatedRequest): Promise<{
        id: number;
        revokedAt: Date | null;
    }>;
}
export {};
