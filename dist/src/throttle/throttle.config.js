"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.THROTTLER_OPTIONS = exports.ADMIN_LIMIT_PER_MIN = exports.PUBLIC_LIMIT_PER_MIN = exports.THROTTLE_WINDOW_MS = void 0;
exports.isAdminRoute = isAdminRoute;
const constants_1 = require("@nestjs/common/constants");
const crypto_1 = require("crypto");
const api_key_guard_1 = require("../auth/api-key.guard");
const admin_session_guard_1 = require("../auth/admin-session.guard");
const partner_api_key_guard_1 = require("../auth/partner-api-key.guard");
const mcp_auth_guard_1 = require("../mcp/mcp-auth.guard");
exports.THROTTLE_WINDOW_MS = 60_000;
exports.PUBLIC_LIMIT_PER_MIN = 300;
exports.ADMIN_LIMIT_PER_MIN = 120;
function isAdminRoute(context) {
    const guards = [
        ...(Reflect.getMetadata(constants_1.GUARDS_METADATA, context.getHandler()) ?? []),
        ...(Reflect.getMetadata(constants_1.GUARDS_METADATA, context.getClass()) ?? []),
    ];
    return (guards.includes(api_key_guard_1.ApiKeyGuard) ||
        guards.includes(admin_session_guard_1.AdminSessionGuard) ||
        guards.includes(partner_api_key_guard_1.PartnerApiKeyGuard) ||
        guards.includes(mcp_auth_guard_1.McpAuthGuard));
}
exports.THROTTLER_OPTIONS = [
    {
        name: 'default',
        ttl: exports.THROTTLE_WINDOW_MS,
        limit: exports.PUBLIC_LIMIT_PER_MIN,
        skipIf: isAdminRoute,
    },
    {
        name: 'admin',
        ttl: exports.THROTTLE_WINDOW_MS,
        limit: exports.ADMIN_LIMIT_PER_MIN,
        skipIf: (context) => !isAdminRoute(context),
        generateKey: (context, tracker, name) => {
            const hasHandlerOverride = Reflect.getMetadata(`THROTTLER:LIMIT${name}`, context.getHandler()) !==
                undefined;
            const scope = hasHandlerOverride
                ? `${name}:${context.getClass().name}:${context.getHandler().name}:${tracker}`
                : `${name}:${tracker}`;
            return (0, crypto_1.createHash)('sha256').update(scope).digest('hex');
        },
    },
];
//# sourceMappingURL=throttle.config.js.map