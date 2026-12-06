export type AdminRole = 'PLATFORM_ADMIN' | 'MASJID_ADMIN';
export interface AuthPrincipal {
    actorId: number;
    username: string;
    role: AdminRole;
    masjidId: number | null;
    authType: 'session' | 'api-key';
    scopes: string[];
}
export type AuthenticatedRequest = import('express').Request & {
    principal?: AuthPrincipal;
};
