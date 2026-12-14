import { PrismaService } from '../prisma/prisma.service';
import { ScheduleBuilderService } from '../schedule-builder/schedule-builder.service';
import { MailService } from '../mail/mail.service';
import { MasjidLogoService } from '../storage/masjid-logo.service';
export declare class PlatformService {
    private readonly prisma;
    private readonly scheduleBuilder?;
    private readonly mail?;
    private readonly logos?;
    constructor(prisma: PrismaService, scheduleBuilder?: ScheduleBuilderService | undefined, mail?: MailService | undefined, logos?: MasjidLogoService | undefined);
    provision(dto: {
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
    }, actorId: number): Promise<{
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
    update(id: number, dto: {
        name?: string;
        address?: string;
        websiteUrl?: string | null;
        latitude?: number;
        longitude?: number;
        timezone?: string;
        themeColor?: string;
        isActive?: boolean;
        status?: string;
    }, actorId: number): Promise<{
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
    createAdmin(masjidId: number, email: string, password: string, actorId: number, role?: 'MASJID_OWNER' | 'MASJID_ADMIN' | 'MASJID_EDITOR', actorRole?: string): Promise<{
        id: any;
        email: any;
        role: any;
        masjidId: number;
    }>;
    createCredential(masjidId: number, name: string, scopes: string[], actorId: number, actorRole?: string): Promise<{
        id: number;
        name: string;
        keyPrefix: string;
        scopes: string[];
        key: string;
    }>;
    listAdmins(masjidId: number): Promise<{
        createdAt: Date;
        displayName: string | null;
        email: string;
        id: number;
        isActive: boolean;
        lastLoginAt: Date | null;
        role: string;
    }[]>;
    updateAdmin(masjidId: number, adminId: number, actorId: number, input: {
        password?: string;
        isActive?: boolean;
        role?: 'MASJID_OWNER' | 'MASJID_ADMIN' | 'MASJID_EDITOR';
    }, actorRole?: string): Promise<{
        id: number;
        email: string;
        role: string;
        isActive: boolean;
    }>;
    listCredentials(masjidId: number): Promise<{
        createdAt: Date;
        expiresAt: Date | null;
        id: number;
        keyPrefix: string;
        lastUsedAt: Date | null;
        name: string;
        revokedAt: Date | null;
        scopes: string;
    }[]>;
    revokeCredential(id: number, actorId: number, masjidId: number, actorRole?: string): Promise<{
        id: number;
        revokedAt: Date | null;
    }>;
    listAccessRequests(status?: 'PENDING' | 'APPROVED' | 'REJECTED'): Promise<{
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
    approveAccessRequest(requestId: number, dto: {
        masjidId?: number;
        role: 'PLATFORM_ADMIN' | 'MASJID_OWNER' | 'MASJID_ADMIN' | 'MASJID_EDITOR';
        reviewNote?: string;
    }, actorId: number): Promise<{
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
    rejectAccessRequest(requestId: number, dto: {
        reviewNote?: string;
    }, actorId: number): Promise<{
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
    deleteMasjid(id: number, actorId: number): Promise<{
        deleted: boolean;
        id: number;
        slug: string;
        name: string;
    }>;
    listAllUsers(): Promise<{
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
    deleteUser(userId: number, actorId: number, expectedMasjidId?: number): Promise<{
        deleted: boolean;
        id: number;
        email: string;
    }>;
}
