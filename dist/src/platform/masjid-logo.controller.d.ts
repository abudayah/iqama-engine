import { StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { MasjidLogoService } from '../storage/masjid-logo.service';
export declare class MasjidLogoController {
    private readonly prisma;
    private readonly logos;
    constructor(prisma: PrismaService, logos: MasjidLogoService);
    private tenant;
    upload(file: {
        buffer: Buffer;
    } | undefined, req: AuthenticatedRequest, headerId?: string): Promise<{
        logoUrl: string;
        logoUpdatedAt: Date;
    }>;
    remove(req: AuthenticatedRequest, headerId?: string): Promise<void>;
    publicLogo(slug: string, response: Response): Promise<StreamableFile>;
}
