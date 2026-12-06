"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ROLE_PERMISSIONS = void 0;
exports.ROLE_PERMISSIONS = {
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
//# sourceMappingURL=permissions.js.map