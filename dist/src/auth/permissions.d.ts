import type { AdminRole } from './auth.types';
export type Permission = 'platform:masjids:manage' | 'platform:governance:write' | 'platform:governance:read' | 'masjid:profile:write' | 'masjid:iqama:write' | 'masjid:overrides:write' | 'masjid:staff:manage' | 'masjid:apikeys:manage';
export declare const ROLE_PERMISSIONS: Record<AdminRole, readonly Permission[]>;
