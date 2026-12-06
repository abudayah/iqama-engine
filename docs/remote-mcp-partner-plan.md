# Remote MCP Plan: Partner Masjid Admins (Non-Destructive Settings)

## Goal

Extend the existing stateless Streamable HTTP Remote MCP server (`POST /api/v1/mcp`) and OAuth 2.1 + PKCE (`S256`) infrastructure in `src/mcp/` so **partner masjid admins** (`MASJID_OWNER`, `MASJID_ADMIN`, and `MASJID_EDITOR`) can connect Claude (Claude.ai Web/Mobile, Claude Desktop, Claude Code) to inspect and adjust **non-destructive, reversible settings strictly for their own masjid**.

- **Zero Prisma schema migrations required:** `McpOAuthCode` and `McpOAuthToken` in [`prisma/schema.prisma`](../prisma/schema.prisma) already have `adminAccountId` (linked to `AdminAccount` -> `Masjid`) and `scope` (`String`).
- **100% backward compatibility:** `PLATFORM_ADMIN` behavior (static `MCP_SUPERADMIN_TOKEN` + OAuth `mcp:superadmin`, `list_masjids`, optional `masjidId` on reads, `masjidId = 1` pinned writes, and platform-wide `submit_hijri_override`) remains intact.

---

## 1. Current State Summary

| File                                                                          | Current Behavior                                                                                                                                                                                                  | Gap for Partner Admins                                                                                                                                                                                                                                        |
| :---------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`src/mcp/mcp-auth.guard.ts`](../src/mcp/mcp-auth.guard.ts)                   | Accepts static `MCP_SUPERADMIN_TOKEN` or OAuth Bearer token (`iqm_at_...`); returns `boolean` without attaching a principal to `req`.                                                                             | Must attach a typed `McpPrincipal` to `req` so `McpController` can build a tenant- and permission-scoped `McpServer`.                                                                                                                                         |
| [`src/mcp/mcp-oauth.service.ts`](../src/mcp/mcp-oauth.service.ts)             | Hardcodes `MCP_OAUTH_SCOPE = 'mcp:superadmin'` and rejects any account where `role !== 'PLATFORM_ADMIN'` in `approveAuthorization`, `exchangeAuthorizationCode`, `exchangeRefreshToken`, and `verifyAccessToken`. | Must support partner roles (`MASJID_OWNER`, `MASJID_ADMIN`, `MASJID_EDITOR`) with `mcp:partner` scope, live masjid status checks, and principal resolution.                                                                                                   |
| [`src/mcp/mcp-oauth.controller.ts`](../src/mcp/mcp-oauth.controller.ts)       | `GET authorize/info` and `POST approve` restrict to `@Roles('PLATFORM_ADMIN')`.                                                                                                                                   | Must allow partner roles, return masjid/scope context for the consent UI, and add self-service connection list/revoke endpoints.                                                                                                                              |
| [`src/mcp/mcp.controller.ts`](../src/mcp/mcp.controller.ts)                   | Calls `this.mcpTools.createServer()` with no arguments.                                                                                                                                                           | Must pass `req.mcpPrincipal` into `this.mcpTools.createServer(principal)`.                                                                                                                                                                                    |
| [`src/mcp/mcp-tools.service.ts`](../src/mcp/mcp-tools.service.ts)             | All 9 read tools accept optional `masjidId` (default `1`); all 6 write tools hardcode `PRIMARY_MASJID_ID = 1`; `writeAuditLog` hardcodes `actorId: null, actorRole: 'MCP_SUPERADMIN'`.                            | Must dynamically register only tools permitted for `principal`, omit `masjidId` from partner schemas (bind strictly to `principal.masjidId`), add `get_masjid_profile` and `update_masjid_profile`, and attribute `AuditLog` + `createdBy` to the real actor. |
| [`src/mcp/mcp-instructions.ts`](../src/mcp/mcp-instructions.ts)               | Static `MCP_SERVER_INSTRUCTIONS`, `MCP_TOOL_CATALOG`, and `MCP_PROMPT_CATALOG` hardcode Masjid al-Hidayah (`America/Vancouver`).                                                                                  | Must provide dynamic builders parameterized by `McpPrincipal` (masjid name, timezone, role-filtered tools/prompts).                                                                                                                                           |
| [`src/mcp/platform-mcp.controller.ts`](../src/mcp/platform-mcp.controller.ts) | `GET /api/v1/platform/mcp/setup` is `PLATFORM_ADMIN`-only and documents static bearer token setup.                                                                                                                | Add `GET /api/v1/partner/admin/mcp/setup` returning OAuth 2.1 setup details, role-filtered tool/prompt catalog, and masjid-specific Claude Project prompt.                                                                                                    |

---

## 2. Authentication, OAuth 2.1 & Principal Model

### 2.1 Auth Mechanism for Partners: OAuth 2.1 Only

- Partner admins authenticate **exclusively via OAuth 2.1 + PKCE (`S256`)** backed by their `AdminSessionGuard` login on `/admin/mcp-authorize`.
- **Do not** accept partner `ApiCredential` keys (`x-api-key`) on `/api/v1/mcp`: partner API credentials are strictly read-only (`['schedule:read', 'hijri:read']`) for display screens and should not become long-lived write credentials.
- `MCP_SUPERADMIN_TOKEN` continues to work unchanged for `PLATFORM_ADMIN` CLI/bridge usage.

### 2.2 OAuth Scopes & Discovery Metadata

In [`src/mcp/mcp-oauth.service.ts`](../src/mcp/mcp-oauth.service.ts):

- Export `MCP_SUPERADMIN_SCOPE = 'mcp:superadmin'` (keep `MCP_OAUTH_SCOPE = MCP_SUPERADMIN_SCOPE` as an alias for backward compatibility) and `MCP_PARTNER_SCOPE = 'mcp:partner'`.
- Advertise `scopes_supported: [MCP_SUPERADMIN_SCOPE, MCP_PARTNER_SCOPE]` in both `getProtectedResourceMetadata()` and `getAuthorizationServerMetadata()`.
- **Server-derived scope (never trust client-requested scope):**
  - `PLATFORM_ADMIN` -> always issued `mcp:superadmin`
  - `MASJID_OWNER` | `MASJID_ADMIN` | `MASJID_EDITOR` -> always issued `mcp:partner`

### 2.3 Account & Masjid Eligibility Checks (Live Enforcement)

Create a shared helper (e.g. `assertEligibleMcpAccount(account)`) used in **all four** OAuth lifecycle points (`approveAuthorization`, `exchangeAuthorizationCode`, `exchangeRefreshToken`, and `verifyAccessToken`):

- Include `masjid: { select: { id: true, slug: true, name: true, timezone: true, status: true, isActive: true } }` when loading `adminAccount`.
- **Rules:**
  1. `account.isActive` must be `true`.
  2. If `account.role === 'PLATFORM_ADMIN'` -> eligible as `superadmin`.
  3. If `account.role` is in `['MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR']`:
     - Must have a non-null `account.masjidId` and `account.masjid`.
     - `account.masjid.isActive` must be `true` and `account.masjid.status !== 'SUSPENDED'` (mirrors [`src/auth/auth.service.ts`](../src/auth/auth.service.ts) `isMasjidBlockedForAccount`: `PENDING_APPROVAL` masjids may configure drafts via human OAuth sessions, while `SUSPENDED` or inactive masjids are blocked immediately).
  4. `PENDING_USER` or any other role -> **rejected**.
- **Immediate revocation guarantee:** Because `verifyAccessToken` and `exchangeRefreshToken` re-check `account.isActive`, `account.role`, `account.masjidId`, and `account.masjid.status`, deactivating a staff member, demoting them, or suspending their masjid immediately invalidates all active MCP access and refresh tokens.

### 2.4 Typed `McpPrincipal` (`src/mcp/mcp.types.ts`)

```ts
import type { Permission } from '../auth/permissions';

export type PartnerMcpRole = 'MASJID_OWNER' | 'MASJID_ADMIN' | 'MASJID_EDITOR';

export type McpPrincipal =
  | {
      kind: 'superadmin';
      authMethod: 'static-token' | 'oauth';
      actorId: number | null;
      actorRole: 'PLATFORM_ADMIN' | 'MCP_SUPERADMIN';
      email: string | null;
      masjidId: 1;
      scope: 'mcp:superadmin';
    }
  | {
      kind: 'partner';
      authMethod: 'oauth';
      actorId: number;
      actorRole: PartnerMcpRole;
      email: string;
      masjidId: number;
      masjidName: string;
      masjidSlug: string;
      masjidTimezone: string;
      masjidStatus: string;
      permissions: readonly Permission[];
      scope: 'mcp:partner';
    };

export type McpAuthenticatedRequest = import('express').Request & {
  mcpPrincipal?: McpPrincipal;
};
```

- `McpAuthGuard.canActivate()` attaches `request.mcpPrincipal`:
  - Static `MCP_SUPERADMIN_TOKEN` -> `{ kind: 'superadmin', authMethod: 'static-token', actorId: null, actorRole: 'MCP_SUPERADMIN', email: null, masjidId: 1, scope: 'mcp:superadmin' }`.
  - OAuth Bearer token -> resolved from `oauthService.verifyAccessToken(incomingToken)` (with `permissions: ROLE_PERMISSIONS[role]`).
- `McpController.handlePost()` reads `req.mcpPrincipal` (throwing `401` defensively if missing) and passes it to `this.mcpTools.createServer(req.mcpPrincipal)`.

### 2.5 OAuth Consent & Self-Service Connection Management

In [`src/mcp/mcp-oauth.controller.ts`](../src/mcp/mcp-oauth.controller.ts):

1. Update `@Roles('PLATFORM_ADMIN')` to `@Roles('PLATFORM_ADMIN', 'MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR')` on:
   - `GET /api/v1/mcp/oauth/authorize/info`
   - `POST /api/v1/mcp/oauth/approve`
2. Enrich `GET /api/v1/mcp/oauth/authorize/info` response using `req.principal`:
   - Return `{ clientId, clientName, redirectOrigin, scope, role, masjid }` where `scope` is derived from `req.principal.role` (`mcp:superadmin` vs `mcp:partner`) and `masjid` is `{ id, slug, name, timezone }` (partner's masjid or primary masjid for superadmin).
   - Reject with `403` if a partner account has no masjid or its masjid is suspended/inactive.
3. Add self-service connection management endpoints (guarded by `AdminSessionGuard, RolesGuard` for the same 4 roles):
   - `GET /api/v1/mcp/oauth/connections` — list active (`revokedAt: null`, `refreshExpiresAt > now`) `McpOAuthToken` records belonging to `req.principal.actorId` (`id`, `clientId`, `clientName`, `scope`, `createdAt`, `lastUsedAt`, `refreshExpiresAt`; **never** return token hashes).
   - `POST /api/v1/mcp/oauth/connections/:id/revoke` — revoke a token owned by `req.principal.actorId` (`where: { id, adminAccountId: req.principal.actorId, revokedAt: null }`), writing `AuditLog` (`MCP_OAUTH_TOKEN_REVOKED`).

---

## 3. Tenant Isolation & Non-Destructive Partner Tool Surface

### 3.1 Hard Tenant Isolation Rules

1. **No `masjidId` input for partners:** Partner tool Zod schemas MUST omit `masjidId`. Handlers always use `targetMasjidId = principal.masjidId` derived strictly from the authenticated `McpPrincipal`.
2. **Existing service-level isolation is already verified:**
   - `IqamaRulesService.consumePreviewId` rejects cross-masjid `previewId` reuse (`IQAMA_PREVIEW_MISMATCH`).
   - `OverrideService.getOverride`, `updateOverride`, and `softDeleteOverride` all filter by `{ id, masjidId, deletedAt: null }`.
   - `QiyamConfigService`, `CalendarOverrideService.upsertSpecialPrayer`, and `ScheduleService` all take `masjidId`.
3. **Never register platform-owned or cross-tenant tools for partners:**
   - `list_masjids` — **Superadmin only**
   - `submit_hijri_override` — **Superadmin only** (`CalendarOverride` is platform-owned; partners may read Hijri status via `get_hijri_status` but never write it).

### 3.2 Partner Tool Matrix (Permission-Gated via `ROLE_PERMISSIONS`)

Every tool registered for a `partner` principal is gated by [`src/auth/permissions.ts`](../src/auth/permissions.ts) (`ROLE_PERMISSIONS[principal.actorRole]`):

#### Read & Dry-Run Tools (`readOnlyHint: true, openWorldHint: false`)

| Tool Name                    | Required Permission  | Roles                | Behavior for Partner                                                                                                                                                           |
| :--------------------------- | :------------------- | :------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `get_masjid_profile` _(new)_ | _(any partner role)_ | Owner, Admin, Editor | Returns safe profile for `principal.masjidId`: `id`, `slug`, `name`, `address`, `latitude`, `longitude`, `timezone`, `themeColor`, `status`, `isActive`. **Strips `logoKey`.** |
| `get_schedule`               | _(any partner role)_ | Owner, Admin, Editor | Single `date` or `[start_date, end_date]` (max 366 days) for `principal.masjidId`.                                                                                             |
| `get_iqama_rules`            | _(any partner role)_ | Owner, Admin, Editor | Active, latest, upcoming rules and version history for `principal.masjidId`.                                                                                                   |
| `get_iqama_rules_catalog`    | _(any partner role)_ | Owner, Admin, Editor | Global catalog of valid rule types, bounds, and guardrails.                                                                                                                    |
| `preview_iqama_rules`        | `masjid:iqama:write` | Owner, Admin         | Dry-run proposed `RuleSet` for `principal.masjidId` and issue single-use `previewId` bound to `principal.masjidId`.                                                            |
| `get_hijri_status`           | _(any partner role)_ | Owner, Admin, Editor | Current Gregorian/Hijri date in `principal.masjidTimezone` + active platform moon-sighting status (read-only).                                                                 |
| `get_eid_prayers`            | _(any partner role)_ | Owner, Admin, Editor | Configured Eid al-Fitr / Eid al-Adha times for `principal.masjidId` (`admin = true`).                                                                                          |
| `get_qiyam_config`           | _(any partner role)_ | Owner, Admin, Editor | Ramadan Qiyam time for `principal.masjidId` (defaults to current Hijri year in `principal.masjidTimezone`).                                                                    |
| `list_overrides`             | _(any partner role)_ | Owner, Admin, Editor | Active (`deletedAt: null`) temporary overrides for `principal.masjidId`.                                                                                                       |

#### Non-Destructive Write Tools (`readOnlyHint: false, destructiveHint: true, openWorldHint: false`)

All write tools retain `destructiveHint: true` (MCP HITL prompt), require the two-step chat confirmation table in `instructions`, invalidate cache for `principal.masjidId`, write `AuditLog`, and return a post-write live verification schedule slice.

| Tool Name                       | Required Permission      | Roles                | Behavior & Non-Destructive Guardrails                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| :------------------------------ | :----------------------- | :------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `update_masjid_profile` _(new)_ | `masjid:profile:write`   | Owner, Admin         | Updates optional safe profile/location fields on `principal.masjidId`: `name` (trimmed non-empty, max 120 chars), `address` (max 300 chars), `latitude` (`-90..90`), `longitude` (`-180..180`), `timezone` (validated via `Intl.DateTimeFormat`), `themeColor` (`/^\#[0-9a-fA-F]{6}$/`). Requires at least one field. **Never accepts `slug`, `status`, `isActive`, `logoKey`, or `logoUrl`.** Calls `scheduleBuilder.invalidateCache(undefined, undefined, principal.masjidId)`, writes `AuditLog` (`MASJID_LOCATION_UPDATED` with `beforeJson`/`afterJson`), and returns safe updated profile + today's live verification schedule. |
| `save_iqama_rules_version`      | `masjid:iqama:write`     | Owner, Admin         | Append-only new `IqamaRuleVersion` for `principal.masjidId` with `previewId`, `expectedRevision`, `acknowledgeConflicts`, and 60-day `allowFarFutureEffectiveFrom` guard. Sets `createdBy: \`mcp:${principal.email}\``.                                                                                                                                                                                                                                                                                                                                                                                                               |
| `create_or_update_override`     | `masjid:overrides:write` | Owner, Admin, Editor | Creates or updates a single `FIXED` / `OFFSET` override for `principal.masjidId` with `assertNoOverlap` (`409`) and cache invalidation.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `soft_delete_override`          | `masjid:overrides:write` | Owner, Admin, Editor | Soft-deletes a single active override by `id` belonging to `principal.masjidId` (returns error if ID belongs to another masjid) and restores rule-computed times.                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `set_qiyam_config`              | `masjid:overrides:write` | Owner, Admin, Editor | Upserts Ramadan last-10-nights Qiyam `start_time` (`HH:mm`) for `principal.masjidId`, invalidates `principal.masjidId` cache.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `set_eid_prayers`               | `masjid:overrides:write` | Owner, Admin, Editor | Upserts `EID_AL_FITR` / `EID_AL_ADHA` date and canonical `'1st Eid Prayer'` / `'2nd Eid Prayer'` times for `principal.masjidId`, invalidates `principal.masjidId` cache.                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

### 3.3 Explicitly Excluded Operations (Never Exposed via Partner MCP)

- `list_masjids` and any cross-tenant reads
- `submit_hijri_override` and `deleteHijriOverride` (platform-owned `CalendarOverride`)
- `adhan-config` mutations (platform-owned)
- Bulk `clearAllOverrides`
- Staff / invite management (`masjid:staff:manage`)
- API key creation / revocation (`masjid:apikeys:manage`)
- Logo upload / removal (binary media pipeline)
- Masjid `slug`, `status`, `isActive`, or deletion

---

## 4. Dynamic Instructions, Prompts & Audit Attribution

### 4.1 Dynamic Instructions & Prompts ([`src/mcp/mcp-instructions.ts`](../src/mcp/mcp-instructions.ts))

- Replace hardcoded Masjid al-Hidayah strings with builder helpers:
  - `buildMcpServerInstructions(principal: McpPrincipal): string`:
    - For `superadmin`: preserves existing Masjid al-Hidayah instructions verbatim.
    - For `partner`: references `${principal.masjidName} (timezone ${principal.masjidTimezone})`, keeps the 4 mandatory rules (Markdown tables, 12-hour times, plain masjid language, two-step chat confirmation + post-write verification), lists **only** the write tools available to the partner's role, and explicitly notes that moon-sighting / Hijri calendar overrides are platform-managed (read-only).
  - `buildPartnerClaudeProjectPrompt(masjidName: string, timezone: string): string` for the partner setup UI.
  - `getToolCatalogForPrincipal(principal)` and `getPromptCatalogForPrincipal(principal)` so `McpToolsService` and `PartnerMcpController` share one source of truth.
- Register prompts dynamically in `McpToolsService.registerPrompts(server, principal)`:
  - `this-weeks-schedule` — uses `${masjidName}` (all roles).
  - `update-iqama-times` — registered only when `superadmin` or `permissions.includes('masjid:iqama:write')`; uses `${masjidName}`.
  - `temporary-override` — registered when `superadmin` or `permissions.includes('masjid:overrides:write')`; uses `${masjidName}`.
  - `moon-sighting-and-eid` (superadmin) vs `eid-and-qiyam` (partner with `masjid:overrides:write`) — partner prompt covers Qiyam and Eid setup only, without asking to submit a moon-sighting override.
  - `update-masjid-profile` (partner with `masjid:profile:write`) — guided check and update of masjid name, address, coordinates, timezone, or theme color.

### 4.2 Audit Log Attribution

Update `writeAuditLog(principal: McpPrincipal, entry)` in [`src/mcp/mcp-tools.service.ts`](../src/mcp/mcp-tools.service.ts):

- `actorId`: `principal.actorId` (real `AdminAccount.id` for OAuth superadmin & partner; `null` for static `MCP_SUPERADMIN_TOKEN`).
- `actorRole`: `principal.actorRole` (`'PLATFORM_ADMIN'`, `'MCP_SUPERADMIN'`, `'MASJID_OWNER'`, `'MASJID_ADMIN'`, `'MASJID_EDITOR'`).
- `masjidId`: `entry.masjidId` (always `principal.masjidId` for partner writes).
- Include `via: 'mcp'` inside `afterJson` (when `afterJson` is an object) so audit logs distinguish MCP writes from web admin UI writes without changing the `AuditLog` schema.
- Set `IqamaRuleVersion.createdBy` to `principal.email ? \`mcp:${principal.email}\` : 'mcp-superadmin'`.

---

## 5. Partner Setup Endpoint (`src/mcp/partner-mcp.controller.ts`)

Add a new controller `PartnerMcpController` mounted at `@Controller('api/v1/partner/admin/mcp')`, guarded by `@UseGuards(AdminSessionGuard, RolesGuard)` and `@Roles('PLATFORM_ADMIN', 'MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR')`:

- `GET /api/v1/partner/admin/mcp/setup`:
  - Resolves target masjid using the same `tenant(req, x-masjid-id)` rule as [`src/platform/partner-admin.controller.ts`](../src/platform/partner-admin.controller.ts) (partner roles always bound to `req.principal.masjidId`; `PLATFORM_ADMIN` may pass `x-masjid-id` or default to `1`).
  - Returns:
    - `endpointPath`: `'/api/v1/mcp'`
    - `transport`: `'streamable-http'`
    - `authMethod`: `'oauth2'`
    - `scope`: `'mcp:partner'` (or `'mcp:superadmin'` for platform admin)
    - `rateLimitPerMin`: `ADMIN_LIMIT_PER_MIN` (`120`)
    - `masjid`: `{ id, slug, name, timezone, status }`
    - `readTools`: role-filtered list
    - `writeTools`: role-filtered list
    - `prompts`: role-filtered list
    - `setupGuides`:
      - `connectorUrl`: `'<API_BASE_URL>/api/v1/mcp'` (for Claude.ai Web/Mobile & Claude Desktop Connectors using OAuth 2.1)
      - `claudeCodeCommand`: `'claude mcp add --transport http iqama-engine <API_BASE_URL>/api/v1/mcp'` (Claude Code handles OAuth 2.1 automatically)
      - `claudeProjectName`: `\`${masjid.name} Schedule\``
      - `claudeProjectSystemPrompt`: `buildPartnerClaudeProjectPrompt(masjid.name, masjid.timezone)`
- Register `PartnerMcpController` in [`src/mcp/mcp.module.ts`](../src/mcp/mcp.module.ts).

---

## 6. Frontend Consent Page Coordination (Separate Repo Note)

When updating the frontend `/admin/mcp-authorize` page and Partner Admin settings UI:

1. Allow `MASJID_OWNER`, `MASJID_ADMIN`, and `MASJID_EDITOR` (not only `PLATFORM_ADMIN`) to access `/admin/mcp-authorize`.
2. Display the `masjid.name` and `scope` returned by `GET /api/v1/mcp/oauth/authorize/info` so partner admins clearly see they are granting Claude access to manage non-destructive settings **only for their own masjid**.
3. Surface the Partner MCP setup card using `GET /api/v1/partner/admin/mcp/setup` and active connection revocation using `GET /api/v1/mcp/oauth/connections` + `POST /api/v1/mcp/oauth/connections/:id/revoke`.

---

## 7. Implementation Checklist for Kiro

1. **Create `src/mcp/mcp.types.ts`:**
   - Define `PartnerMcpRole`, `McpPrincipal`, and `McpAuthenticatedRequest`.
2. **Update `src/mcp/mcp-oauth.service.ts`:**
   - Export `MCP_SUPERADMIN_SCOPE` and `MCP_PARTNER_SCOPE` (keep `MCP_OAUTH_SCOPE` alias).
   - Update `getProtectedResourceMetadata()` and `getAuthorizationServerMetadata()` to advertise both scopes.
   - Implement `assertEligibleMcpAccount()` checking `isActive`, role allowlist, and (for partners) `masjid.isActive && masjid.status !== 'SUSPENDED'`.
   - Update `approveAuthorization`, `exchangeAuthorizationCode`, `exchangeRefreshToken`, and `verifyAccessToken` to support partner accounts, derive scope from role, record real `actorRole` and `masjidId` in `AuditLog`, and return a full `McpPrincipal` from `verifyAccessToken`.
   - Add `listConnections(adminAccountId)` and `revokeConnection(tokenId, adminAccountId, actorRole, masjidId)`.
3. **Update `src/mcp/mcp-auth.guard.ts`:**
   - Attach `request.mcpPrincipal` for both static `MCP_SUPERADMIN_TOKEN` and OAuth Bearer tokens.
4. **Update `src/mcp/mcp-oauth.controller.ts`:**
   - Expand `@Roles(...)` on `authorize/info` and `approve` to include `MASJID_OWNER`, `MASJID_ADMIN`, `MASJID_EDITOR`.
   - Enrich `authorize/info` with `scope`, `role`, and `masjid` context.
   - Add `GET connections` and `POST connections/:id/revoke`.
5. **Update `src/mcp/mcp-instructions.ts`:**
   - Add `buildMcpServerInstructions(principal)`, `buildPartnerClaudeProjectPrompt(masjidName, timezone)`, `getToolCatalogForPrincipal(principal)`, and `getPromptCatalogForPrincipal(principal)`.
   - Keep existing `MCP_SERVER_INSTRUCTIONS`, `MCP_TOOL_CATALOG`, `MCP_PROMPT_CATALOG`, and `CLAUDE_PROJECT_SYSTEM_PROMPT` exports intact for backward compatibility.
6. **Update `src/mcp/mcp-tools.service.ts` & `src/mcp/mcp.controller.ts`:**
   - Change `createServer(principal: McpPrincipal)` signature and pass `req.mcpPrincipal` from `McpController.handlePost`.
   - For partner principals:
     - Omit `masjidId` from all read/write tool schemas; always use `principal.masjidId`.
     - Register `get_masjid_profile` (instead of `list_masjids`) and `update_masjid_profile` (when `masjid:profile:write`).
     - Gate `preview_iqama_rules` + `save_iqama_rules_version` on `masjid:iqama:write`.
     - Gate `create_or_update_override`, `soft_delete_override`, `set_qiyam_config`, `set_eid_prayers` on `masjid:overrides:write`.
     - Do **not** register `list_masjids` or `submit_hijri_override`.
   - Update `writeAuditLog(principal, entry)` and `IqamaRuleVersion.createdBy` attribution.
   - Make `registerPrompts(server, principal)` dynamic per principal.
7. **Create `src/mcp/partner-mcp.controller.ts` & register in `src/mcp/mcp.module.ts`:**
   - Implement `GET /api/v1/partner/admin/mcp/setup`.
   - Verify `isAdminRoute` in [`src/throttle/throttle.config.ts`](../src/throttle/throttle.config.ts) already covers `PartnerMcpController` (via `AdminSessionGuard`) and `McpController` (via `McpAuthGuard`).
8. **Update documentation:**
   - Add a Partner Admin OAuth 2.1 section to [`docs/remote-mcp-setup.md`](./remote-mcp-setup.md).

---

## 8. Verification & Test Plan

### Unit Tests (`src/mcp/*.spec.ts`)

- **`mcp-oauth.service.spec.ts` & `mcp-oauth.controller.spec.ts`:**
  - `MASJID_OWNER`, `MASJID_ADMIN`, and `MASJID_EDITOR` can authorize, exchange code, refresh, and verify tokens with `scope: 'mcp:partner'`.
  - `PENDING_USER` is rejected (`403` / `invalid_grant`).
  - Partner whose masjid is `SUSPENDED` or `isActive: false` is rejected on authorize, token exchange, refresh, and `verifyAccessToken` (immediate revocation).
  - Partner whose masjid is `PENDING_APPROVAL` is allowed (draft configuration).
  - Client requesting `scope=mcp:superadmin` while logged in as a partner still receives `mcp:partner`.
  - `listConnections` / `revokeConnection` only return/revoke tokens belonging to the calling `adminAccountId`.
- **`mcp-auth.guard.spec.ts`:**
  - Attaches `kind: 'superadmin'` for static token and superadmin OAuth token; attaches `kind: 'partner'` with `masjidId` and `permissions` for partner OAuth token.
- **`mcp-tools.service.spec.ts`:**
  - **Tool surface gating:**
    - `MASJID_OWNER` & `MASJID_ADMIN`: have `get_masjid_profile`, `update_masjid_profile`, `preview_iqama_rules`, `save_iqama_rules_version`, overrides, Qiyam, Eid; do **not** have `list_masjids` or `submit_hijri_override`.
    - `MASJID_EDITOR`: has read tools + overrides/Qiyam/Eid writes; does **not** have `preview_iqama_rules`, `save_iqama_rules_version`, `update_masjid_profile`, `list_masjids`, or `submit_hijri_override`.
    - `PLATFORM_ADMIN`: retains full existing tool surface.
  - **Strict tenant isolation:**
    - Partner tool calls always query/mutate `principal.masjidId` (never masjid `1` or another masjid's ID).
    - `soft_delete_override` / `create_or_update_override` with another masjid's override ID fails cleanly without modifying it.
    - `save_iqama_rules_version` attributes `createdBy: 'mcp:<partner-email>'` and writes `AuditLog` with `actorId`, `actorRole`, `masjidId: principal.masjidId`.
  - **`update_masjid_profile`:**
    - Validates timezone (`Invalid IANA timezone`), lat/lng bounds, `themeColor` regex, and requires at least one field.
    - Rejects/strips disallowed fields (`slug`, `status`, `isActive`, `logoKey`).
    - Invalidates cache for `principal.masjidId`, writes `AuditLog` with `beforeJson`/`afterJson`, and returns safe profile + live verification schedule.
  - **Instructions & prompts:**
    - Partner `initialize` instructions contain the partner's masjid name and timezone, and omit `submit_hijri_override`.
- **`partner-mcp.controller.spec.ts`:**
  - Returns role-filtered tools/prompts and partner masjid info; ignores arbitrary `x-masjid-id` header for partner roles.

### E2E Tests (`test/app.e2e-spec.ts`)

- Partner OAuth Bearer token hitting `POST /api/v1/mcp`:
  - `initialize` returns partner masjid instructions.
  - `tools/list` returns only permitted partner tools (no `list_masjids`, no `submit_hijri_override`, no `masjidId` parameter on partner tools).
  - `tools/call` for `get_masjid_profile` and `update_masjid_profile` succeeds for partner's own masjid.
- Existing superadmin E2E tests continue to pass unchanged.

### Final Checks

```bash
npm run lint
npm run test
npm run test:e2e
npm run build
```
