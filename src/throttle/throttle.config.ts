import { ExecutionContext } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import type { ThrottlerModuleOptions } from '@nestjs/throttler';
import { createHash } from 'crypto';
import { ApiKeyGuard } from '../auth/api-key.guard';
import { AdminSessionGuard } from '../auth/admin-session.guard';
import { PartnerApiKeyGuard } from '../auth/partner-api-key.guard';
import { McpAuthGuard } from '../mcp/mcp-auth.guard';

/** Window for both limits. */
export const THROTTLE_WINDOW_MS = 60_000;
/**
 * Public routes (schedule, health, public Hijri reads), per client IP.
 * Generous on purpose: display screens poll the schedule and must never be blocked.
 */
export const PUBLIC_LIMIT_PER_MIN = 300;
/**
 * Routes protected by ApiKeyGuard (all admin routes), per client IP, ONE shared
 * counter for all of them. This is also what slows down guessing the admin key.
 */
export const ADMIN_LIMIT_PER_MIN = 120;

/**
 * A route is an "admin route" when ApiKeyGuard is applied to its handler or
 * its controller. New guarded routes are covered automatically.
 */
export function isAdminRoute(context: ExecutionContext): boolean {
  const guards = [
    ...((Reflect.getMetadata(GUARDS_METADATA, context.getHandler()) as
      unknown[] | undefined) ?? []),
    ...((Reflect.getMetadata(GUARDS_METADATA, context.getClass()) as
      unknown[] | undefined) ?? []),
  ];
  return (
    guards.includes(ApiKeyGuard) ||
    guards.includes(AdminSessionGuard) ||
    guards.includes(PartnerApiKeyGuard) ||
    guards.includes(McpAuthGuard)
  );
}

export const THROTTLER_OPTIONS: ThrottlerModuleOptions = [
  {
    name: 'default',
    ttl: THROTTLE_WINDOW_MS,
    limit: PUBLIC_LIMIT_PER_MIN,
    skipIf: isAdminRoute,
  },
  {
    name: 'admin',
    ttl: THROTTLE_WINDOW_MS,
    limit: ADMIN_LIMIT_PER_MIN,
    skipIf: (context) => !isAdminRoute(context),
    // One bucket per client for standard admin routes (120/min).
    // Routes with a stricter per-handler @Throttle({ admin: ... }) override
    // (e.g. onboarding access-request 5/5m, MCP OAuth approve 15/min) get their
    // own per-handler bucket so routine admin page loads (like /auth/me or
    // /onboarding/masjids) do not immediately trip a 3-5 req/window limit.
    generateKey: (context, tracker, name) => {
      const hasHandlerOverride =
        Reflect.getMetadata(`THROTTLER:LIMIT${name}`, context.getHandler()) !==
        undefined;
      const scope = hasHandlerOverride
        ? `${name}:${context.getClass().name}:${context.getHandler().name}:${tracker}`
        : `${name}:${tracker}`;
      return createHash('sha256').update(scope).digest('hex');
    },
  },
];
