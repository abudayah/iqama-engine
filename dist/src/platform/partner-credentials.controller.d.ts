import type { AuthenticatedRequest } from '../auth/auth.types';
import { PlatformService } from './platform.service';
declare class CreatePartnerCredentialDto {
    name: string;
    scopes?: string[];
}
export declare class PartnerCredentialsController {
    private readonly platform;
    constructor(platform: PlatformService);
    private tenant;
    list(req: AuthenticatedRequest, headerId?: string): Promise<{
        createdAt: Date;
        expiresAt: Date | null;
        id: number;
        keyPrefix: string;
        lastUsedAt: Date | null;
        name: string;
        revokedAt: Date | null;
        scopes: string;
    }[]>;
    create(dto: CreatePartnerCredentialDto, req: AuthenticatedRequest, headerId?: string): Promise<{
        id: number;
        name: string;
        keyPrefix: string;
        scopes: string[];
        key: string;
    }>;
    revoke(id: number, req: AuthenticatedRequest, headerId?: string): Promise<{
        id: number;
        revokedAt: Date | null;
    }>;
}
export {};
