import { PrismaService } from '../prisma/prisma.service';
export declare class AuthService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    login(username: string, password: string): Promise<{
        token: string;
        csrf: string;
        expiresAt: Date;
        account: {
            id: number;
            username: string;
            role: string;
            masjidId: number | null;
            masjid: {
                id: number;
                slug: string;
                name: string;
            } | null;
        };
    }>;
    logout(token: string): Promise<void>;
    authenticateSession(token: string): Promise<{
        actorId: number;
        username: string;
        role: 'PLATFORM_ADMIN' | 'MASJID_ADMIN';
        masjidId: number | null;
        authType: 'session';
        scopes: string[];
        csrfHash: string;
    } | null>;
    authenticateApiKey(key: string): Promise<{
        actorId: number;
        username: string;
        role: 'MASJID_ADMIN';
        masjidId: number;
        authType: 'api-key';
        scopes: string[];
    } | null>;
}
