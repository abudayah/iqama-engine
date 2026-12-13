import { StreamableFile } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthService } from '../auth/auth.service';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { MasjidLogoService } from '../storage/masjid-logo.service';
export declare class MasjidLogoController {
    private readonly prisma;
    private readonly logos;
    private readonly authService?;
    constructor(prisma: PrismaService, logos: MasjidLogoService, authService?: AuthService | undefined);
    private tenant;
    upload(file: {
        buffer: Buffer;
    } | undefined, req: AuthenticatedRequest, headerId?: string): Promise<{
        logoUrl: string;
        logoUpdatedAt: Date;
    }>;
    remove(req: AuthenticatedRequest, headerId?: string): Promise<void>;
    publicLogo(slug: string, req: Request, response: Response): Promise<StreamableFile>;
}
