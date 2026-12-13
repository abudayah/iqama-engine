import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { GoogleAuthService } from './google-auth.service';
import { TurnstileService } from './turnstile.service';
import type { AuthenticatedRequest } from './auth.types';
declare class LoginDto {
    email: string;
    password: string;
}
declare class RegisterDto {
    displayName: string;
    email: string;
    password: string;
    turnstileToken?: string;
}
declare class VerifyEmailDto {
    code: string;
    email?: string;
}
declare class ResendVerificationDto {
    email?: string;
}
declare class GoogleLoginDto {
    idToken: string;
}
export declare class AuthController {
    private readonly auth;
    private readonly googleAuth;
    private readonly turnstile?;
    constructor(auth: AuthService, googleAuth: GoogleAuthService, turnstile?: TurnstileService | undefined);
    register(dto: RegisterDto, req: Request, res: Response): Promise<{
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
        expiresAt: Date;
        onboardingRequired: boolean;
        emailVerificationRequired: boolean;
    }>;
    verifyEmail(dto: VerifyEmailDto, req: Request): Promise<{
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
    resendVerification(dto: ResendVerificationDto, req: Request): Promise<{
        sent: boolean;
    }>;
    login(dto: LoginDto, res: Response): Promise<{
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
            emailVerified: any;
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
