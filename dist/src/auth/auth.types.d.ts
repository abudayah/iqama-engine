import type { Permission } from './permissions';
export type AdminRole = 'PLATFORM_ADMIN' | 'MASJID_OWNER' | 'MASJID_ADMIN' | 'MASJID_EDITOR' | 'PENDING_USER';
export type MasjidStatus = 'PENDING_APPROVAL' | 'ACTIVE' | 'SUSPENDED';
export interface AuthPrincipal {
    actorId: number;
    username: string;
    email?: string | null;
    displayName?: string | null;
    avatarUrl?: string | null;
    role: AdminRole;
    masjidId: number | null;
    masjidStatus?: MasjidStatus | null;
    authType: 'session' | 'api-key';
    scopes: string[];
    permissions?: Permission[];
}
export type AuthenticatedRequest = import('express').Request & {
    principal?: AuthPrincipal;
};
