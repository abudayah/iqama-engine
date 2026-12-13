# Remote MCP Server Plan (Superadmin & Claude Only)

## Goal

Expose a **Remote MCP** endpoint inside `iqama-engine` for **superadmin (`PLATFORM_ADMIN` / Masjid al-Hidayah)** use with **Claude**, restricted strictly to **non-destructive / reversible schedule and rule operations** (reading schedules and configs, dry-run previewing and appending `IqamaRuleVersion` records, submitting Hijri moon-sighting overrides, setting Qiyam/Eid times, creating/updating prayer overrides, and single-ID `soft_delete_override`).

- **Tenant scope:** Read and dry-run preview tools accept an optional `masjidId` (defaulting to `1`) alongside a read-only `list_masjids` tool. All superadmin write tools **require** an explicit `masjidId` (on `submit_hijri_override`, required when `eidConfig` is provided). Preview tokens are bound to their masjid, and suspended masjids are blocked from writes (`CalendarOverride` remains platform-wide by design).

---

## 1. Architecture & Transport

- **Location & `OverrideService` Consolidation:** Add a dedicated NestJS module at `src/mcp/` inside `iqama-engine` instead of a standalone proxy service. MCP tools call existing services (`ScheduleService`, `ScheduleBuilderService`, `IqamaRulesService`, `CalendarOverrideService`, `QiyamConfigService`, `OverrideService`, `PlatformService`, `PrismaService`) directly in-process, reusing domain guardrails, `AuditLog`, and `invalidateCache(...)`.
  - **Prerequisite refactor:** [`src/override/override.service.ts`](../src/override/override.service.ts) currently only implements `getOverridesForRange`, `assertNoOverlap`, `findOverlaps`, and `applyOverrides` (CRUD + cache invalidation are duplicated in [`src/admin/admin.controller.ts`](../src/admin/admin.controller.ts) and [`src/platform/partner-admin.controller.ts`](../src/platform/partner-admin.controller.ts)). Extract `listOverrides`, `createOverride`, `updateOverride`, and `softDeleteOverride` (including `assertNoOverlap` and invalidating both old and new date ranges via `scheduleBuilder.invalidateCache`) into `OverrideService` so `src/mcp/` reuses one canonical implementation.
- **Per-Request `McpServer` + Stateless `StreamableHTTPServerTransport` Lifecycle:** Use `@modelcontextprotocol/sdk` with `StreamableHTTPServerTransport` in stateless mode (`sessionIdGenerator: undefined`, `enableJsonResponse: true`) mounted at `/api/v1/mcp`.
  - **Per-request server instantiation:** In `@modelcontextprotocol/sdk`, a stateless `StreamableHTTPServerTransport` is single-use per HTTP request, and `McpServer.connect(transport)` binds a single `_transport` at a time (sharing one `McpServer` across concurrent requests throws `"Already connected"` or clobbers responses). `McpToolsService` must expose a `createServer(): McpServer` factory called **per `POST /api/v1/mcp` request** paired with a fresh `StreamableHTTPServerTransport`, closing both on `res.on('close', ...)`, while NestJS domain services (`IqamaRulesService` with its `previewTokens` map, `ScheduleBuilderService`, `PrismaService`) remain singletons.
  - **`enableJsonResponse: true`:** Returns `application/json` on stateless `POST` calls rather than `text/event-stream` SSE framing, avoiding reverse-proxy/Nginx buffering issues and session affinity across restarts.
  - **Explicit `405` handlers:** `McpController` must define explicit `@Get()` and `@Delete()` handlers returning `405 Method Not Allowed` with `Allow: POST` (otherwise NestJS/Express returns `404 Not Found`, breaking Streamable HTTP client SSE probes).
- **`ValidationPipe` Compatibility & Zod Re-Validation:** [`src/app.setup.ts`](../src/app.setup.ts) configures a global `ValidationPipe` with `whitelist: true`. The MCP controller accepts `@Req() req, @Res() res` and passes `req.body` directly to `transport.handleRequest(req, res, req.body)` so JSON-RPC 2.0 fields (`jsonrpc`, `id`, `method`, `params`) are not stripped.
  - Because DTO `class-validator` pipes do not run on MCP tool payloads, **every controller/DTO validation rule must be enforced in Zod schemas and tool handlers**:
    - `MAX_RANGE_DAYS = 366`, mutual-exclusion of `date` vs `start_date`/`end_date`, and `start_date <= end_date` from [`src/schedule/schedule.controller.ts`](../src/schedule/schedule.controller.ts) (`ScheduleService` does not enforce these).
    - Strict `/^\d{4}-\d{2}-\d{2}$/` dates with `endDate >= startDate` on overrides (required by raw SQL `substr("startDate", 1, 10)` in `OverrideService`), `prayer` in `['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']`, `FIXED` time regex `/^([01]\d|2[0-3]):[0-5]\d$/`, and `OFFSET` integer minutes regex `/^[+-]?\d+$/`.

---

## 2. Authentication, Authorization & Rate Limiting

### Phase 1: Bearer Token Auth (Claude Code & `mcp-remote` Bridge)

- Add `MCP_SUPERADMIN_TOKEN` in [`src/config/app.config.ts`](../src/config/app.config.ts) (never reuse `ADMIN_PASSWORD`, so the AI integration token can be rotated or revoked independently).
- Create `McpAuthGuard` accepting `Authorization: Bearer <token>` (case-insensitive scheme, safely handling string or array headers) or `x-api-key`, validating via `SHA-256` + `timingSafeEqual` (matching [`src/auth/api-key.guard.ts`](../src/auth/api-key.guard.ts)).
- Reject with `401 Unauthorized` when `MCP_SUPERADMIN_TOKEN` is unset, shorter than `32` characters, or equal to `ADMIN_PASSWORD` (enforcing credential separation in code), or when the incoming token is missing/invalid. Never log `authorization` or `x-api-key` headers.
- **Claude client compatibility:**
  - **Claude Code:** Supports Streamable HTTP + static `Authorization: Bearer` headers natively (`claude mcp add --transport http ...`).
  - **Claude Desktop:** Native remote Connectors UI requires OAuth 2.1 (Phase 2); in Phase 1, connect via `npx mcp-remote` in `claude_desktop_config.json` passing the `Authorization` header.

### Phase 2: OAuth 2.1 (Deferred — Only for Claude.ai Web/Mobile & Native Desktop Connectors UI)

- Claude.ai's web/mobile and native Desktop custom connector UI require **OAuth 2.1 with PKCE (`S256`) and Dynamic Client Registration (DCR)** for authenticated remote MCP servers.
- If direct browser/mobile/native-Desktop connection is needed later, add:
  - `/.well-known/oauth-protected-resource` (RFC 9728, paired with `WWW-Authenticate: Bearer resource_metadata="..."` on `401` responses from `McpAuthGuard`)
  - `/.well-known/oauth-authorization-server` (RFC 8414)
  - `/oauth/register` (rate-limited/bounded DCR)
  - `/oauth/authorize` (gated behind the existing `PLATFORM_ADMIN` session login + PKCE `S256`)
  - `/oauth/token`

### Rate Limiting & CORS

- **Throttling:** Register `McpAuthGuard` inside `isAdminRoute` in [`src/throttle/throttle.config.ts`](../src/throttle/throttle.config.ts) so `/api/v1/mcp` shares the `ADMIN_LIMIT_PER_MIN` (`120 req/min`) bucket instead of the public `300 req/min` bucket.
- **CORS (optional for local MCP Inspector):** If testing from browser-based MCP Inspector, add `Authorization`, `Accept`, `mcp-session-id`, and `mcp-protocol-version` to `allowedHeaders` in [`src/app.setup.ts`](../src/app.setup.ts). Never add `localhost` inspector origins to production `CORS_ORIGIN`.

---

## 3. Non-Destructive Tool Surface (Allowlist)

Only register the allowlisted read, dry-run preview, and reversible/append-only write tools below using `zod` schemas. **Do not** register `clearAllOverrides`, `deleteCalendarOverride`, `revoke`, `staff`, `api-credentials`, `adhan-config` mutations, or `platform/masjids` mutations.

### Read & Dry-Run Preview Tools (`readOnlyHint: true, openWorldHint: false`)

All tenant-scoped tools below accept an optional `masjidId` (defaulting to `1`).

| Tool Name                 | Underlying Service                      | Purpose & Guardrails                                                                                                                                                                                                                                                                                                                                                     |
| :------------------------ | :-------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `list_masjids`            | `PlatformService.list`                  | List masjids (`id`, `slug`, `name`, `timezone`, `status`, `isActive`) so Claude never guesses `masjidId`.                                                                                                                                                                                                                                                                |
| `get_schedule`            | `ScheduleService`                       | Inspect computed Azan/Iqama times for `date` or `[start_date, end_date]` (enforcing `MAX_RANGE_DAYS = 366` and verifying masjid existence).                                                                                                                                                                                                                              |
| `get_iqama_rules`         | `IqamaRulesService.getConfig`           | View active/latest/upcoming Iqama rules, `currentRevision`, and version history summary (omit raw `settings` strings on older historical versions unless requested by `versionId` to avoid context bloat).                                                                                                                                                               |
| `get_iqama_rules_catalog` | `IqamaRulesService.getCatalog`          | Discover valid rule types, fields, and allowed ranges.                                                                                                                                                                                                                                                                                                                   |
| `preview_iqama_rules`     | `IqamaRulesService.preview`             | Dry-runs proposed `rules` (accepted as a typed Zod object and `JSON.stringify`-serialized) + optional `effectiveFrom`; returns single-use `previewId` (`ipv_...`, 10m TTL), `currentRevision`, `summary`, `conflicts`, `warnings`, and 14-day side-by-side `days`. _(Marked `readOnlyHint: true` so Claude can dry-run without triggering a write confirmation prompt.)_ |
| `get_hijri_status`        | `CalendarOverrideService.getStatus`     | Check current Gregorian/Hijri date using `dayjs().tz(masjid.timezone)` and any active `CalendarOverride`.                                                                                                                                                                                                                                                                |
| `get_eid_prayers`         | `CalendarOverrideService.getEidPrayers` | Always passes `admin = true` and `masjid.timezone` so configured Eid times are returned even outside the 3-day public approach window.                                                                                                                                                                                                                                   |
| `get_qiyam_config`        | `QiyamConfigService.getForYear`         | View Ramadan Qiyam start time for optional `hijriYear` (defaults to current Hijri year in `masjid.timezone`).                                                                                                                                                                                                                                                            |
| `list_overrides`          | `OverrideService`                       | List active (`deletedAt: null`) single-day or date-range prayer overrides for `masjidId`.                                                                                                                                                                                                                                                                                |

### Guarded Write Tools (`readOnlyHint: false, destructiveHint: true, openWorldHint: false`)

All write tools are **strictly pinned to `masjidId = 1`** (Masjid al-Hidayah) and keep `destructiveHint: true` (MCP default) so Claude clients enforce human-in-the-loop confirmation before mutating live published prayer times.

| Tool Name                   | Underlying Service                            | Guardrails & Behavior                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| :-------------------------- | :-------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `save_iqama_rules_version`  | `IqamaRulesService.createVersion`             | Requires `rules` (typed Zod object -> `JSON.stringify`), `previewId`, `expectedRevision`, optional `effectiveFrom`, optional `reason`, and `acknowledgeConflicts` (when `conflictDays > 0`). Guard against monotonic `effectiveFrom` lock-out (`IqamaRulesService` rejects future versions earlier than `latest.effectiveFrom`): reject `effectiveFrom` > 60 days ahead unless `allowFarFutureEffectiveFrom: true` is passed. Attributes `createdBy: 'mcp-superadmin'`, invalidates `masjidId = 1` cache, and writes `AuditLog` (`IQAMA_RULE_VERSION_CREATED`). |
| `submit_hijri_override`     | `CalendarOverrideService.submitOverride`      | Submits moon-sighting month length (`29 \| 30`) and optional Eid config (using canonical `'1st Eid Prayer'` / `'2nd Eid Prayer'` labels), calls **`scheduleBuilder.invalidateCache(undefined, undefined, 0)`** (global epoch `0` because `CalendarOverride` is platform-wide), and writes `AuditLog` (`CALENDAR_OVERRIDE_SUBMITTED`).                                                                                                                                                                                                                           |
| `set_qiyam_config`          | `QiyamConfigService.upsert`                   | Upserts `start_time` (`HH:mm`) for optional `hijriYear` (defaults to current Hijri year in primary masjid timezone) on `masjidId = 1`, calls `scheduleBuilder.invalidateCache(undefined, undefined, 1)`, and writes `AuditLog` (`QIYAM_UPDATED`).                                                                                                                                                                                                                                                                                                               |
| `set_eid_prayers`           | `CalendarOverrideService.upsertSpecialPrayer` | Accepts `type` (`'EID_AL_FITR' \| 'EID_AL_ADHA'`), `hijriYear`, `date` (`YYYY-MM-DD`), and `firstPrayerTime` / `secondPrayerTime` (`HH:mm`) on `masjidId = 1`. **Constructs exact labels `'1st Eid Prayer'` and `'2nd Eid Prayer'` server-side** (because `ScheduleBuilderService.buildMonth` matches those exact strings and silently falls back to `07:00`/`08:30` otherwise). Calls `scheduleBuilder.invalidateCache(undefined, undefined, 1)` and writes `AuditLog` (`EID_PRAYERS_UPDATED`).                                                                |
| `create_or_update_override` | `OverrideService`                             | Creates (no `id`) or patches (with `id`) a prayer override (`FIXED` or `OFFSET`) on `masjidId = 1`, enforces `assertNoOverlap` (`409`), invalidates both old and new date ranges (`masjidId = 1`), and writes `AuditLog` (`OVERRIDE_CREATED` / `OVERRIDE_UPDATED`).                                                                                                                                                                                                                                                                                             |
| `soft_delete_override`      | `OverrideService`                             | Soft-deletes a single active override by `id` on `masjidId = 1` (`deletedAt: new Date()`), invalidates `masjidId = 1` cache, and writes `AuditLog` (`OVERRIDE_DELETED` with `beforeJson`). Necessary for safe rollback because patching an unintended override to `OFFSET: "0"` does **not** restore rule-computed times (`applyOverrides` still rounds `Azan + 0` via `ceilingToNearest5` and sets `has_overrides: true`, overriding weekly Fri–Thu Fajr/Isha rules).                                                                                          |

---

## 4. Imam UX & Conversational Experience

Safety and formatting should live inside the MCP server (`src/mcp/`) so every Claude client (Claude Desktop, Claude.ai, Claude Code) delivers the same Imam-friendly experience automatically without requiring client-side `SKILL.md` installations.

### MCP Server `instructions` (Auto-Injected on `initialize`)

Configure `instructions` on `McpServer` (`new McpServer(serverInfo, { instructions })`) so Claude automatically enforces:

1. **Markdown Tables Everywhere:** Present daily/weekly (Fri–Thu) schedules, before/after rule previews, and active overrides in clean Markdown tables (never raw JSON or unordered bullet dumps).
2. **12-Hour Display Times:** Always display times to the Imam in 12-hour format (`5:30 AM`, `7:30 PM`), while passing `HH:mm` (`24h`) to MCP tools internally.
3. **Plain Masjid Language:** Never surface internal protocol/implementation identifiers (`previewId`, `expectedRevision`, `requestHash`, `iqama_clamped`, or `OFFSET`) in chat. Translate clamps and conflicts into plain English (e.g., _"Adjusted to 6:15 AM so Fajr ends at least 60 minutes before sunrise"_ or _"Kept at least 3 minutes after Azan"_).
4. **Mandatory Two-Step Chat Confirmation Before Every Write:** Built-in MCP tool approval prompts only display raw JSON arguments (`{"previewId": "ipv_...", "start_time": "21:30"}`). Before calling **any** write tool (`save_iqama_rules_version`, `submit_hijri_override`, `set_qiyam_config`, `set_eid_prayers`, `create_or_update_override`, `soft_delete_override`), Claude must:
   - Inspect current state first (e.g. `get_schedule`, `list_overrides`, `get_iqama_rules` + `preview_iqama_rules`, `get_hijri_status`, `get_eid_prayers`, or `get_qiyam_config`),
   - Show a **Proposed Change** Markdown table (Prayer/Item, Dates, Current Time -> Proposed Time, and any plain-English warnings), and
   - Wait for an explicit **"Yes" / "Confirm"** reply in chat before invoking the write tool.

### Deterministic Server-Side Formatting & Post-Write Verification (`src/mcp/mcp-formatters.ts`)

- **Pre-formatted `12h` & Plain-English Payloads:** Do not rely on LLM mental arithmetic to convert `24h` strings (which risks errors on `00:xx`, `12:xx`, and `13:xx–23:xx`). Tool handlers attach pre-formatted `12h` display strings (e.g., `00:00` -> `12:00 AM`, `13:45` -> `1:45 PM`), Hijri date labels, and plain-English clamp/conflict explanations alongside structured fields.
- **Post-Write Live Verification:** Every write tool returns the **post-invalidation live schedule slice** (re-queried after `invalidateCache(...)`) so Claude immediately renders a **"Published & Verified"** Markdown table confirming what display screens now show.

### Built-in MCP Prompts (`server.registerPrompt`)

Register one-click starter prompts on `McpServer` (surfaced in Claude Desktop's `+` menu and as `/` commands in Claude Code) so the Imam does not have to phrase requests from scratch:

- `this-weeks-schedule` — _"Show this Friday–Thursday Azan & Iqama times"_
- `update-iqama-times` — _"Guided Iqama rule change with preview table & confirmation"_
- `temporary-override` — _"Set or cancel a temporary prayer time override"_
- `moon-sighting-and-eid` — _"Guided Hijri month-end moon sighting, Ramadan Qiyam, or Eid prayer setup"_

### Claude Project Template (No Local Skill Dependency)

- Do **not** rely on client-side `SKILL.md` files for safety or formatting rules.
- Provide a short copy-paste **Claude Project** system prompt in `docs/` for the Imam's daily Claude Desktop / Claude.ai workspace (e.g., _"Masjid al-Hidayah Schedule"_), keeping chats focused on Port Coquitlam / Masjid al-Hidayah conventions.

---

## 5. Safety, Timezone & Audit Guardrails

1. **Code-Enforced + Prompted Preview-Before-Save:** Enforced in code by `IqamaRulesService` (`previewId`, `expectedRevision`, `acknowledgeConflicts`), `destructiveHint: true` on all write tools, and the Section 4 MCP `instructions` requiring a Proposed Change table and explicit chat confirmation before every write (plus post-write live schedule verification).
2. **`AuditLog` Attribution:** Because `Override`, `CalendarOverride`, `SpecialPrayer`, and `QiyamConfig` have no `notes` or `createdBy` columns in [`prisma/schema.prisma`](../prisma/schema.prisma), every MCP write must create a `PrismaService.auditLog` row (`actorId: null`, `actorRole: 'MCP_SUPERADMIN'`, `masjidId`, `action`, `resourceType`, `resourceId`, `beforeJson`, `afterJson`), in addition to `createdBy: 'mcp-superadmin'` on `IqamaRuleVersion`.
3. **Timezone Invariant:** Always resolve current dates and Hijri years in the masjid's IANA timezone via `dayjs().tz(masjid.timezone)` — never bare `dayjs()` (which runs under `TZ=UTC` in tests and production, shifting Vancouver dates by +1 day after 5 PM local time).
4. **Domain Invariants & Secret Hygiene:** All writes preserve Iqama >= Azan + 3 min, Fajr <= sunrise - 60 min, 5-minute rounding, 409 conflict checks on overlapping overrides, and epoch cache invalidation (`0` for platform-wide `CalendarOverride`, `1` for primary masjid writes). Tool responses must strip internal fields (`logoKey`) and never expose or log API keys, password hashes, session tokens, auth headers, or environment secrets.

---

## 6. Implementation Checklist

1. **Dependencies:** Install `@modelcontextprotocol/sdk` and a compatible `zod` version verified under `"module": "nodenext"` and `typescript@^7.0.2` in [`tsconfig.json`](../tsconfig.json).
2. **`OverrideService` Refactor:** Extract `listOverrides`, `createOverride`, `updateOverride`, and `softDeleteOverride` (with overlap checks and cache invalidation) into [`src/override/override.service.ts`](../src/override/override.service.ts) and wire existing controllers to reuse it.
3. **Config, Auth & Throttling:** Add `MCP_SUPERADMIN_TOKEN` (>= 32 chars and `!== ADMIN_PASSWORD`) to [`src/config/app.config.ts`](../src/config/app.config.ts), implement `McpAuthGuard`, register it in `isAdminRoute` in [`src/throttle/throttle.config.ts`](../src/throttle/throttle.config.ts), and optionally add MCP headers (`Authorization`, `Accept`, `mcp-session-id`, `mcp-protocol-version`) to `allowedHeaders` in [`src/app.setup.ts`](../src/app.setup.ts).
4. **MCP Module (`src/mcp/`):**
   - `mcp-formatters.ts` — deterministic `24h` -> `12h` time formatter, plain-English clamp/conflict message builders, and post-write schedule slice helpers.
   - `mcp-tools.service.ts` — exposes `createServer()` factory configuring `McpServer` `instructions`, registering the allowlisted read/preview/write tools with Zod schemas and `AuditLog` writes, and registering the 4 starter MCP prompts (`registerPrompt`).
   - `mcp.controller.ts` — `POST /api/v1/mcp` guarded by `McpAuthGuard` creating a per-request `McpServer` + `StreamableHTTPServerTransport` (closed on `res.on('close', ...)`), plus explicit `405` handlers for `GET` and `DELETE`.
   - `mcp.module.ts` — wires required domain modules (`ScheduleModule`, `ScheduleBuilderModule`, `IqamaRulesModule`, `HijriCalendarModule`, `OverrideModule`, `PlatformModule`, `PrismaModule`) and registers in [`src/app.module.ts`](../src/app.module.ts).
5. **Tests & Documentation:**
   - Vitest unit tests (`src/mcp/*.spec.ts`): verify `401` when `MCP_SUPERADMIN_TOKEN` is unset, `< 32` chars, equal to `ADMIN_PASSWORD`, missing, or invalid; verify tool allowlist and `readOnlyHint`/`destructiveHint` annotations; verify `masjidId = 1` write pinning, canonical Eid labels, `AuditLog` entries, cache invalidation (`0` vs `1`), concurrent `POST /api/v1/mcp` requests without transport collision, `mcp-formatters.ts` `12h` edge cases (`00:00`, `12:00`, `13:45`), `instructions` & `registerPrompt` registration, and post-write verification payloads.
   - Vitest E2E tests (`test/app.e2e-spec.ts`): exercise `POST /api/v1/mcp` with `Accept: application/json, text/event-stream` (`StreamableHTTPServerTransport` returns `406` without it) for `initialize` (verifying `instructions`), `tools/list`, `tools/call`, `prompts/list`, and `prompts/get`, plus `405` on `GET`/`DELETE`.
   - Documentation: document `MCP_SUPERADMIN_TOKEN` setup, Claude Code (`--transport http`) + Claude Desktop (`mcp-remote`) connection instructions, and a copy-paste **Claude Project** prompt template in `README.md` / `docs/`.
