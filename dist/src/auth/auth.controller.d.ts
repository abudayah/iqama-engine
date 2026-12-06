import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import type { AuthenticatedRequest } from './auth.types';
declare class LoginDto {
    username: string;
    password: string;
}
export declare class AuthController {
    private readonly auth;
    constructor(auth: AuthService);
    login(dto: LoginDto, res: Response): Promise<{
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
        expiresAt: Date;
    }>;
    logout(req: Request, res: Response): Promise<void>;
    me(req: AuthenticatedRequest): import("./auth.types").AuthPrincipal;
}
export {};
