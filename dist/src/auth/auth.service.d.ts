import { PrismaService } from '../prisma/prisma.service';
import type { AdminRole, MasjidStatus } from './auth.types';
export declare class AuthService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    private issueSession;
    createSessionForAccount(adminId: number): Promise<{
        token: string;
        csrf: string;
        expiresAt: Date;
        account: {
            id: any;
            email: any;
            displayName: any;
            avatarUrl: any;
            role: any;
            masjidId: any;
            permissions: import("./permissions").Permission[];
            masjid: {
                id: any;
                slug: any;
                name: any;
                status: any;
            } | null;
        };
        onboardingRequired: boolean;
    }>;
    login(email: string, password: string): Promise<{
        token: string;
        csrf: string;
        expiresAt: Date;
        account: {
            id: any;
            email: any;
            displayName: any;
            avatarUrl: any;
            role: any;
            masjidId: any;
            permissions: import("./permissions").Permission[];
            masjid: {
                id: any;
                slug: any;
                name: any;
                status: any;
            } | null;
        };
        onboardingRequired: boolean;
    }>;
    logout(token: string): Promise<void>;
    authenticateSession(token: string): Promise<{
        actorId: number;
        email: string;
        displayName: string | null;
        avatarUrl: string | null;
        role: AdminRole;
        masjidId: number | null;
        masjidStatus: MasjidStatus | null;
        authType: 'session';
        scopes: string[];
        permissions: import("./permissions").Permission[];
        csrfHash: string;
    } | null>;
    authenticateApiKey(key: string): Promise<{
        actorId: number;
        email: string;
        role: 'MASJID_ADMIN';
        masjidId: number;
        authType: 'api-key';
        scopes: string[];
    } | null>;
}
