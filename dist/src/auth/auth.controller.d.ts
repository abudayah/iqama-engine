import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { GoogleAuthService } from './google-auth.service';
import type { AuthenticatedRequest } from './auth.types';
declare class LoginDto {
    email: string;
    password: string;
}
declare class GoogleLoginDto {
    idToken: string;
}
export declare class AuthController {
    private readonly auth;
    private readonly googleAuth;
    constructor(auth: AuthService, googleAuth: GoogleAuthService);
    login(dto: LoginDto, res: Response): Promise<{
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
        expiresAt: Date;
    }>;
    google(dto: GoogleLoginDto, res: Response): Promise<{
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
        expiresAt: Date;
        onboardingRequired: boolean;
    }>;
    logout(req: Request, res: Response): Promise<void>;
    me(req: AuthenticatedRequest): import("./auth.types").AuthPrincipal;
}
export {};
