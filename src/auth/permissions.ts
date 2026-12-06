import type { AdminRole } from './auth.types';

export type Permission =
  | 'platform:masjids:manage'
  | 'platform:governance:write'
  | 'platform:governance:read'
  | 'masjid:profile:write'
  | 'masjid:iqama:write'
  | 'masjid:overrides:write'
  | 'masjid:staff:manage'
  | 'masjid:apikeys:manage';

export const ROLE_PERMISSIONS: Record<AdminRole, readonly Permission[]> = {
  PLATFORM_ADMIN: [
    'platform:masjids:manage',
    'platform:governance:write',
    'platform:governance:read',
    'masjid:profile:write',
    'masjid:iqama:write',
    'masjid:overrides:write',
    'masjid:staff:manage',
    'masjid:apikeys:manage',
  ],
  MASJID_OWNER: [
    'platform:governance:read',
    'masjid:profile:write',
    'masjid:iqama:write',
    'masjid:overrides:write',
    'masjid:staff:manage',
    'masjid:apikeys:manage',
  ],
  MASJID_ADMIN: [
    'platform:governance:read',
    'masjid:profile:write',
    'masjid:iqama:write',
    'masjid:overrides:write',
  ],
  MASJID_EDITOR: ['platform:governance:read', 'masjid:overrides:write'],
  PENDING_USER: [],
};
