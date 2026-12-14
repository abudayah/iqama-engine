import { PrismaService } from '../prisma/prisma.service';
export declare class PublicMasjidsController {
    private readonly prisma;
    constructor(prisma: PrismaService);
    listPublicMasjids(): Promise<{
        isDefault: boolean;
        address: string | null;
        id: number;
        latitude: number;
        logoUrl: string | null;
        longitude: number;
        name: string;
        slug: string;
        themeColor: string | null;
        timezone: string;
        websiteUrl: string | null;
    }[]>;
}
