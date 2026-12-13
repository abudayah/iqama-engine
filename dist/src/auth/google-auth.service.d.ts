import { OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';
export declare class GoogleAuthService implements OnModuleInit {
    private readonly prisma;
    private readonly auth;
    constructor(prisma: PrismaService, auth: AuthService);
    onModuleInit(): void;
    private googleKeys;
    private verifyIdToken;
    signIn(idToken: string): Promise<{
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
}
