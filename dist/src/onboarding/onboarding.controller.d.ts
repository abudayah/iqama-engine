import type { AuthenticatedRequest } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
declare class CreateMasjidOnboardingDto {
    name: string;
    slug: string;
    address?: string;
    latitude: number;
    longitude: number;
    timezone: string;
    themeColor?: string;
}
export declare class OnboardingController {
    private readonly prisma;
    constructor(prisma: PrismaService);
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
