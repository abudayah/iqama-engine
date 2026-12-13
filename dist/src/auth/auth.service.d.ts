import { PrismaService } from '../prisma/prisma.service';
import type { AdminRole, MasjidStatus } from './auth.types';
import { MailService } from '../mail/mail.service';
export declare class AuthService {
    private readonly prisma;
    private readonly mail?;
    constructor(prisma: PrismaService, mail?: MailService | undefined);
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
            emailVerified: any;
            permissions: import("./permissions").Permission[];
            masjid: {
                id: any;
                slug: any;
                name: any;
                status: any;
            } | null;
        };
        onboardingRequired: boolean;
        emailVerificationRequired: boolean;
    }>;
    register(displayName: string, email: string, password: string): Promise<{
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
            emailVerified: any;
            permissions: import("./permissions").Permission[];
            masjid: {
                id: any;
                slug: any;
                name: any;
                status: any;
            } | null;
        };
        onboardingRequired: boolean;
        emailVerificationRequired: boolean;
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
            emailVerified: any;
            permissions: import("./permissions").Permission[];
            masjid: {
                id: any;
                slug: any;
                name: any;
                status: any;
            } | null;
        };
        onboardingRequired: boolean;
        emailVerificationRequired: boolean;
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
        emailVerified: boolean;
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
    private formatAccount;
    verifyEmail(code: string, opts: {
        actorId?: number;
        email?: string;
    }): Promise<{
        verified: boolean;
        account: {
            id: any;
            email: any;
            displayName: any;
            avatarUrl: any;
            role: any;
            masjidId: any;
            emailVerified: any;
            permissions: import("./permissions").Permission[];
            masjid: {
                id: any;
                slug: any;
                name: any;
                status: any;
            } | null;
        };
    }>;
    resendVerification(opts: {
        actorId?: number;
        email?: string;
    }): Promise<{
        sent: boolean;
    }>;
}
