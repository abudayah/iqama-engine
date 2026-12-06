# Multi-Masjid Support — Backend Implementation Tasks

> **Repository:** [`abudayah/iqama-engine`](https://github.com/abudayah/iqama-engine)  
> **Scope:** Backend only (`iqama-engine`)  
> **Goal:** Allow multiple partner masjids to use the API and their own admin API credentials while keeping Adhan rules and Hijri month-end decisions under the control of the platform's own administrators.

## Progress tracker

Update this table as work is completed. The status values are: `Not started`, `In progress`, `Blocked`, and `Done`.

| ID     | Workstream                                         | Priority | Status      | Owner / PR | Notes                                                    |
| ------ | -------------------------------------------------- | -------: | ----------- | ---------- | -------------------------------------------------------- |
| MMB-01 | Confirm tenant and configuration rules             |       P0 | Done        | PR #19      | Initial tenant and global policy ownership recorded below |
| MMB-02 | Add masjid and administrator data models           |       P0 | Done        | PR #19      | Masjid, AdminAccount, ApiCredential, AdminSession, AuditLog |
| MMB-03 | Add masjid-owned configuration relationships       |       P0 | Done        | PR #19      | Iqama rules, overrides, Eid and Qiyam |
| MMB-04 | Migrate existing single-masjid data                |       P0 | Done        | PR #19      | Additive migration backfills tenant 1; backup still required |
| MMB-05 | Add masjid context and tenant resolution           |       P0 | Done        | PR #19      | Session/API-key principals carry masjidId |
| MMB-06 | Implement authentication and API credentials       |       P0 | In progress | PR #19      | Login/session, key hashing/revocation and bootstrap; account/key management remains |
| MMB-07 | Implement role and permission guards               |       P0 | In progress | PR #19      | New platform/partner route guards; legacy route consolidation remains |
| MMB-08 | Scope all admin APIs and database access           |       P0 | In progress | PR #19      | New partner endpoints tenant-scoped; legacy platform endpoints remain |
| MMB-09 | Make schedule generation tenant-aware              |       P0 | In progress | PR #19      | Tenant location/timezone, Iqama, overrides, Eid and Qiyam paths |
| MMB-10 | Make schedule cache tenant-aware                   |       P0 | Done        | PR #19      | Tenant/global epoch keys and in-flight isolation |
| MMB-11 | Protect platform-governed Adhan and Hijri settings |       P0 | In progress | PR #19      | Partner read endpoints; legacy writes platform-key protected |
| MMB-12 | Add masjid provisioning and default configuration  |       P0 | In progress | PR #19      | Provisioning, admin/key creation and revocation; account lifecycle remains |
| MMB-13 | Add audit logging                                  |       P1 | In progress | PR #19      | Provisioning and partner mutations audited; legacy mutations remain |
| MMB-14 | Harden validation and operational behavior         |       P1 | Not started | —          | Timezones, missing config, key revocation                |
| MMB-15 | Add tenant-isolation and regression tests          |       P0 | In progress | PR #19      | Credential tests added; full two-tenant isolation matrix remains a release gate |
| MMB-16 | Update backend API and operations documentation    |       P1 | In progress | PR #19      | README, AGENTS and findings updated; runbook review remains |

**Overall status:** In progress — partner onboarding is blocked until all remaining P0 tenant-isolation tests pass.  
**Release gate:** Do not enable partner masjids in production until all P0 tasks and their acceptance criteria are complete.

---

## 1. Scope and principles

### In scope

- Multi-masjid data ownership in the engine database.
- Per-masjid name, address (optional), latitude, longitude and IANA timezone.
- Separate partner administrator identities.
- Unique API credentials per masjid for server-to-server API access.
- Role-based authorization for platform administrators and masjid administrators.
- Tenant isolation for schedule generation, Iqama rules, overrides, Eid configuration and other masjid-owned data.
- Read-only access for partner masjid administrators to centrally governed Adhan and Hijri month-end settings.
- Tenant-aware caching, cache invalidation, audit logging, migrations and automated tests.

### Out of scope for this backend task plan

- Changes to `iqama-ui`, React pages, navigation, visual design or browser state management.
- Mobile app or widget changes.
- Self-service registration or public onboarding workflows.
- Billing, subscriptions, plans or payment processing.
- Per-masjid Adhan calculation customization in the first release.
- Per-masjid Hijri month-length decisions in the first release.
- A mandatory database migration from SQLite to PostgreSQL. The schema should be designed cleanly for multi-tenancy, but the pilot can retain the current database unless operational needs require otherwise.

### Non-negotiable implementation principles

1. **Tenant identity comes from authentication.** For admin writes and tenant-specific reads, resolve `masjidId` from the authenticated administrator or API credential. Never trust a `masjidId` sent in a request body, query parameter or arbitrary header as proof of access.
2. **Enforce tenant ownership in every database query.** A route-level guard alone is insufficient. Reads, updates, deletes, overlap checks, previews and cache operations must all be tenant-scoped.
3. **Keep platform governance separate.** Partner masjid administrators can inspect the active Adhan and Hijri calendar decisions, but cannot change them.
4. **Keep credentials distinct.** Browser administrator login credentials and machine-to-machine API keys serve different purposes and must not be interchangeable.
5. **Do not silently use another masjid's data or configuration.** Missing tenant configuration should be an explicit error or a clearly represented unconfigured state.
6. **Preserve the existing single-masjid behavior through a controlled migration.** The existing masjid becomes the first tenant; existing configuration must not be lost.

---

## 2. Decisions to confirm before implementation

These decisions are intentionally stated as recommended defaults so implementation can proceed without expanding the first release unnecessarily.

| Decision                      | Recommended v1 behavior                                                                                                                                  | Future extension                                              |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Tenant onboarding             | Platform admin creates each masjid manually                                                                                                              | Self-service onboarding after operational experience          |
| Masjid identifier             | Internal immutable ID plus unique URL/API slug                                                                                                           | Slug changes via controlled admin operation                   |
| Schedule API tenant selection | API credential identifies the masjid; public route may also include a slug if the API is intentionally public                                            | Multiple credentials/scopes per masjid                        |
| Iqama rule versions           | Separate versions for each masjid                                                                                                                        | Rule templates copied from a platform default                 |
| Prayer-time overrides         | Owned by one masjid                                                                                                                                      | Bulk import/export                                            |
| Eid prayer configuration      | Separate for each masjid                                                                                                                                 | More advanced event types if required                         |
| Adhan settings                | Centrally managed and shared by all tenants (assumes v1 partners share the same region/madhab as the current Port Coquitlam settings)                    | Optional platform-assigned policy profiles                    |
| Hijri month-end decisions     | Centrally managed and shared by all tenants                                                                                                              | Optional platform-assigned calendar policy profiles           |
| Legacy public routes          | Keep existing unauthenticated `GET /api/v1/schedule` and `GET /api/v1/hijri-calendar/*` resolving to the primary masjid so current displays do not break | Deprecate or migrate displays to slug/key routes later        |
| API keys                      | Unique, random, revocable credential per masjid                                                                                                          | Multiple named keys with different scopes and expiry policies |
| Database                      | Keep SQLite for the first controlled pilot if it meets deployment needs                                                                                  | PostgreSQL when concurrency, operations or scale justify it   |

### Important calendar and timezone decision

Adhan effective dates are represented as local calendar dates, and the schedule is built using the masjid timezone. A platform-wide Adhan configuration therefore means **the same rule version/policy is applied to each masjid's own local date**, not that all masjids share one clock or timezone. Confirm this interpretation before implementing effective-date resolution.

For Hijri month-end decisions, the v1 recommendation is one centrally managed decision for each Hijri year/month, shared by all partner masjids. Confirm that this matches the intended moon-sighting policy. Do not add per-masjid variation until there is a concrete requirement and a clear precedence rule.

---

## 3. Current backend observations relevant to this work

The following are implementation starting points observed in the current `main` branch. Re-check the live code before making changes because files and line numbers can change.

| Area                        | Current observation                                                                                                                                                                                                                             | Multi-masjid implication                                                                                                                         |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Prisma schema               | Uses SQLite and models such as `Override`, `CalendarOverride`, `SpecialPrayer`, `QiyamConfig`, Adhan config versions/periods and Iqama rule versions                                                                                            | Existing records have no tenant ownership field; ownership must be explicitly designed                                                           |
| Authentication              | `ApiKeyGuard` compares `X-API-Key` with one configured `ADMIN_PASSWORD`                                                                                                                                                                         | Replace shared-secret authorization with per-account/per-masjid identity                                                                         |
| Admin controller            | Admin routes are guarded by the shared API-key guard; override operations query records by ID or list globally                                                                                                                                  | Scope every operation to the authenticated tenant or platform role                                                                               |
| Schedule builder & services | `ScheduleBuilderService`, `AdhanAdapter`, `IqamaRulesService` and `AdhanConfigService` capture global location/timezone in their constructors; `HijriCalendarController` and `CalendarOverrideService` call bare `dayjs()` (UTC under `TZ=UTC`) | Pass a masjid-specific timezone and location context through schedule generation, `AdhanAdapter`, rule/config services, and Hijri helpers        |
| Schedule builder            | Loads rule versions, Adhan configuration, special prayers and other settings from shared tables                                                                                                                                                 | Each read must use the correct ownership boundary                                                                                                |
| Preview tokens & raw SQL    | `IqamaRulesService.previewTokens` is an in-memory map not bound to a tenant (and `latestVersionId()` is global); `OverrideService` uses `$queryRaw` with `substr(...)`; `PATCH /api/v1/admin/overrides/:id` does not reject soft-deleted rows   | Bind preview tokens and revisions to `masjidId`; add `masjidId` to raw SQL queries; reject soft-deleted rows on `PATCH`                          |
| Hijri / Eid write coupling  | `POST /api/v1/hijri-calendar/override` bundles platform-owned `CalendarOverride` and masjid-owned `SpecialPrayer` (Eid) writes; no standalone Eid write endpoint exists                                                                         | Split Eid CRUD into dedicated masjid-scoped endpoints; keep `CalendarOverride` platform-admin-only                                               |
| Schedule cache              | In-flight schedule work and cache keys are based only on `yearMonth`; `CacheModule` caps entries at `max: 100`; `clearAllOverrides` and `saveQiyamConfig` call `cacheManager.clear()` globally                                                  | Include tenant identity and cache epochs in cache/in-flight keys; avoid global clears on tenant writes; increase cache `max`                     |
| CORS & throttling           | `src/app.setup.ts` sets `credentials: false` and allows `origin: '*'`; `src/throttle/throttle.config.ts` detects admin routes solely via `ApiKeyGuard`                                                                                          | Enable `credentials: true` with explicit origins + CSRF for cookie sessions; update `isAdminRoute` for new guards and add a stricter login limit |
| Eid behavior                | The builder defines fallback Eid times when a `SpecialPrayer` record is absent and maps `'1st Eid Prayer'` / `'2nd Eid Prayer'` to fixed `eid_prayer_1` / `eid_prayer_2` fields                                                                 | Make missing Eid setup explicit and decide backward-compatible response shape before changing `DailySchedule`                                    |

Useful files to inspect while implementing:

- [`prisma/schema.prisma`](https://github.com/abudayah/iqama-engine/blob/main/prisma/schema.prisma)
- [`src/auth/api-key.guard.ts`](https://github.com/abudayah/iqama-engine/blob/main/src/auth/api-key.guard.ts)
- [`src/admin/admin.controller.ts`](https://github.com/abudayah/iqama-engine/blob/main/src/admin/admin.controller.ts)
- [`src/schedule-builder/schedule-builder.service.ts`](https://github.com/abudayah/iqama-engine/blob/main/src/schedule-builder/schedule-builder.service.ts)
- [`src/override/`](https://github.com/abudayah/iqama-engine/tree/main/src/override)
- [`src/adhan-config/`](https://github.com/abudayah/iqama-engine/tree/main/src/adhan-config)
- [`src/hijri-calendar/`](https://github.com/abudayah/iqama-engine/tree/main/src/hijri-calendar)
- [`src/iqama-rules/`](https://github.com/abudayah/iqama-engine/tree/main/src/iqama-rules)

---

# 4. Detailed implementation tasks

## MMB-01 — Confirm tenant and configuration rules

**Priority:** P0  
**Goal:** Resolve the few design decisions that affect the schema and API contracts before migrations are written.

### Tasks

- [ ] Confirm the existing masjid will become the first tenant and identify its canonical name, slug, latitude, longitude and timezone.
- [ ] Confirm that each partner masjid owns its Iqama rule versions, prayer-time overrides, Eid prayer configuration and (if exposed) Qiyam configuration.
- [ ] Confirm that Adhan configuration and Hijri month-end decisions are platform-owned and shared across all tenants in v1, and confirm that all v1 partner masjids share the same region/madhab assumptions as the current Adhan config (e.g., `TwilightAngle`, May–July Isha `-6 min`).
- [ ] Confirm whether schedule endpoints require an API key or whether selected schedule endpoints are intentionally public, and confirm how existing unauthenticated routes (`GET /api/v1/schedule`, `GET /api/v1/hijri-calendar/*`) polled by Masjid al-Hidayah's current display screens will remain backward-compatible (e.g., resolving to the primary masjid via a configured default slug).
- [ ] Confirm whether v1 keeps `eid_prayer_1` / `eid_prayer_2` on `DailySchedule` for backward compatibility (optionally alongside a structured array) or defers arbitrary Eid prayer slots to v2.
- [ ] Confirm whether a masjid may have more than one admin account in v1. Recommended: support multiple accounts in the schema even if the first provisioning process creates only one.
- [ ] Confirm whether a masjid can have more than one API key. Recommended: allow multiple keys so keys can be rotated without downtime, even if the initial provisioning creates one.
- [ ] Decide whether partner admin accounts may manage their own API keys. Recommended for v1: platform admin manages credentials; partner admin cannot view an existing secret and only receives a newly generated secret at creation/rotation.
- [ ] Document the effective-date interpretation for centrally managed Adhan rules in each tenant's local timezone.

### Acceptance criteria

- [ ] The decisions above are recorded in an ADR or approved section of this document.
- [ ] Schema ownership and authorization rules can be implemented without guessing whether a record is global or tenant-owned.

---

## MMB-02 — Add masjid and administrator data models

**Priority:** P0  
**Goal:** Create stable records for each masjid and its human administrators.

### Prisma model requirements

Add a `Masjid` model with at least:

- `id`: immutable primary key (CUID/UUID or the project's established ID convention).
- `name`: display name.
- `slug`: unique, URL-safe identifier.
- `address`: optional human-readable address.
- `latitude`: required numeric coordinate.
- `longitude`: required numeric coordinate.
- `timezone`: required IANA timezone string, e.g. `America/Vancouver`.
- `isActive`: allow the platform to suspend a tenant without deleting its data.
- `createdAt` and `updatedAt`.

Add an `AdminAccount` (or equivalent) model with:

- `id`.
- `masjidId`: nullable only for a platform-level account; required for a masjid-level account.
- `username`: normalized and unique according to the chosen login policy.
- `passwordHash`: a password hash generated by a modern password-hashing algorithm; never store plaintext passwords.
- `role`: explicit role such as `PLATFORM_ADMIN` or `MASJID_ADMIN`.
- `isActive`.
- `createdAt`, `updatedAt`, `lastLoginAt` (optional but useful).

### Tasks

- [ ] Add the `Masjid` model and appropriate relation fields.
- [ ] Add the `AdminAccount` model and relation to `Masjid`.
- [ ] Add unique constraints for slug and normalized username.
- [ ] Add indexes for foreign keys and common lookup fields.
- [ ] Ensure a masjid-level account cannot exist without a masjid association.
- [ ] Ensure a platform-level account cannot accidentally be assigned tenant-level permissions through a nullable `masjidId` alone; role checks must remain explicit.
- [ ] Add DTOs and service-level validation for creating/updating masjid metadata.
- [ ] Validate latitude (`-90` through `90`), longitude (`-180` through `180`) and timezone against the IANA timezone database.
- [ ] Add a service method to retrieve a masjid by internal ID or slug.
- [ ] Do not add public self-registration endpoints in this phase.

### Acceptance criteria

- [ ] A masjid can be created with a unique slug and valid location/timezone.
- [ ] A masjid cannot be created with invalid coordinates, an invalid timezone or a duplicate slug.
- [ ] A masjid admin account is always associated with exactly one masjid.
- [ ] A platform admin account is explicitly distinguishable from a masjid admin account.

---

## MMB-03 — Add masjid ownership to tenant-managed configuration

**Priority:** P0  
**Goal:** Give each masjid independent Iqama and event configuration.

### Tenant-owned records for v1

Add a required `masjidId` relation to these models:

- `IqamaRuleVersion`
- `Override`
- `SpecialPrayer`
- `QiyamConfig` (if Qiyam configuration is part of the supported partner admin API)

The current schema has unique constraints that are global. Change them so they are unique within a masjid where appropriate:

- `SpecialPrayer`: unique by `[masjidId, hijri_year, type]` rather than only `[hijri_year, type]`.
- `QiyamConfig`: unique by `[masjidId, hijri_year]` rather than only `[hijri_year]`.
- `IqamaRuleVersion`: add an index such as `[masjidId, effectiveFrom]`; preserve the rule resolver's tie-breaking behavior within a tenant.
- `Override`: add indexes supporting tenant + prayer + date-range lookups. Keep overlap checks tenant-specific.

### Tasks

- [ ] Add the `masjidId` foreign key and Prisma relation to each tenant-owned model.
- [ ] Add compound unique constraints and indexes appropriate to the model.
- [ ] Update create/update DTOs and service methods so callers cannot choose another tenant by supplying `masjidId`.
- [ ] Update Iqama rule version selection to query only the current masjid's versions.
- [ ] Update override overlap detection to consider only active overrides belonging to the same masjid.
- [ ] Update special-prayer lookups to filter by masjid.
- [ ] Update Qiyam configuration lookups to filter by masjid.
- [ ] Review any seed scripts, import scripts, preview builders and background jobs that read or write these models.
- [ ] Preserve soft-delete semantics for overrides and ensure soft-deleted records remain tenant-scoped.

### Acceptance criteria

- [ ] Two masjids can store different Iqama rule versions for the same effective date.
- [ ] Two masjids can store different Eid dates/times for the same Hijri year and Eid type.
- [ ] Two masjids can have overlapping date-range overrides without conflicting with one another.
- [ ] No tenant-owned query can return another masjid's records.

---

## MMB-04 — Migrate existing single-masjid data

**Priority:** P0  
**Goal:** Convert the current one-masjid installation into the first tenant without losing existing settings.

### Migration strategy

1. Create the first `Masjid` record using the current configured masjid name/location/timezone (or an explicit deployment-provided migration configuration).
2. Backfill all existing tenant-owned records with that new `masjidId`.
3. Keep centrally governed Adhan and Hijri records platform-owned in v1, unless the final ADR explicitly chooses a different ownership model.
4. Make `masjidId` non-null for tenant-owned rows after the backfill is verified.

### Tasks

- [ ] Add a migration that creates the initial tenant in a deterministic, repeatable manner or provide a documented one-time migration command. Note: SQLite cannot `ALTER COLUMN SET NOT NULL` in place (Prisma recreates tables), so either split expand/backfill/contract across two Prisma migrations or perform deterministic SQL creation + backfill before table recreation, consistent with `AGENTS.md`.
- [ ] Backfill `Override`, `SpecialPrayer`, `QiyamConfig` and `IqamaRuleVersion` records with the initial `masjidId`.
- [ ] Confirm treatment of existing `CalendarOverride`, `AdhanConfigVersion` and `AdhanConfigPeriod` records as platform-owned data.
- [ ] Ensure migration fails safely with a useful message if required legacy location/timezone configuration is missing.
- [ ] Verify row counts and key settings before and after migration.
- [ ] Make tenant ownership fields required after backfill.
- [ ] Define and test how the initial `PLATFORM_ADMIN` account is bootstrapped on a migrated production database (e.g., a one-time CLI command).
- [ ] Back up the production database before applying the migration.
- [ ] Provide a rollback plan appropriate to the migration. Do not assume a destructive down-migration can reconstruct data after production traffic begins.
- [ ] Update development seed data so a clean environment gets a default masjid and valid default configuration.

### Acceptance criteria

- [ ] Existing schedules and configuration for the current masjid are unchanged after migration, except for intentional bug fixes documented separately.
- [ ] All tenant-owned legacy records have the initial masjid ID.
- [ ] No tenant-owned record remains unassigned.
- [ ] The migration is tested against a copy of a representative existing database.

---

## MMB-05 — Add authenticated masjid context and tenant resolution

**Priority:** P0  
**Goal:** Resolve the tenant once per request and make it available to controllers and services.

### Tasks

- [ ] Introduce a typed authenticated principal/request context containing at least `actorId`, `role`, `masjidId` (nullable only for platform accounts), and authentication type.
- [ ] Add an authentication guard/strategy that validates the credential and attaches the principal to the request.
- [ ] Add a tenant-context helper/decorator/provider so controllers and services do not repeatedly parse headers or trust request DTOs.
- [ ] For masjid administrators and tenant API keys, resolve the masjid from the credential record.
- [ ] For platform administrators, require an explicit authorized target masjid when performing tenant-specific administration; record both the actor and target tenant.
- [ ] Reject tenant-specific operations when the principal has no tenant context and no valid platform-admin target context.
- [ ] Do not accept `masjidId` from request body as an override of authenticated tenant context.
- [ ] If a route contains a `:masjidSlug`, verify that it matches the credential's tenant unless the caller is a platform admin with explicit authorization.
- [ ] Ensure background jobs and scheduled tasks receive an explicit tenant ID or are explicitly marked as platform-wide. Do not rely on ambient HTTP request context.

### Acceptance criteria

- [ ] Every authenticated tenant request has exactly one resolved tenant context.
- [ ] A partner cannot switch tenants by editing a path, query parameter, header or JSON body.
- [ ] Platform admin cross-tenant operations are explicit and auditable.

---

## MMB-06 — Implement authentication and per-masjid API credentials

**Priority:** P0  
**Goal:** Replace the one shared `ADMIN_PASSWORD` check with separate human login and machine API credentials.

### Administrator authentication

- [ ] Implement username/password verification against `AdminAccount.passwordHash`.
- [ ] Use a modern password-hashing algorithm (for example Argon2id or bcrypt with an appropriate work factor) and follow its deployment guidance.
- [ ] Implement a secure session or short-lived signed access-token mechanism for admin requests. For browser use, prefer secure, HttpOnly, SameSite cookies and add CSRF protection where cookie-based state-changing requests require it.
- [ ] Update `src/app.setup.ts` to support cookie sessions: set `credentials: true` with explicit `CORS_ORIGIN` values (rejecting `origin: '*'` when credentials are enabled), register cookie parsing, and allow any required CSRF/auth headers.
- [ ] Update `src/throttle/throttle.config.ts` so `isAdminRoute` recognizes the new session/role guards (not only `ApiKeyGuard`), and add a stricter rate-limit bucket for `POST /api/v1/auth/login`.
- [ ] Add a one-time CLI/bootstrap procedure to create the first `PLATFORM_ADMIN` account without manual SQL editing.
- [ ] Wire existing `createdBy` columns on `IqamaRuleVersion`, `AdhanConfigVersion`, and `AdhanConfigPeriod` to the authenticated administrator identity instead of hardcoded `'admin'`.
- [ ] Add logout/session invalidation behavior.
- [ ] Add rate limiting and generic failure responses to login to reduce credential guessing and username enumeration.
- [ ] Do not return password hashes or sensitive account fields from any API response.

### Machine API credentials

Add an `ApiCredential` model with at least:

- `id` and `masjidId`.
- `name` or description to identify the integration.
- `keyPrefix` or non-secret identifier for support/debugging.
- `keyHash` (store only a one-way hash of the secret).
- `scopes` or an equivalent permission representation.
- `createdAt`, `createdBy`, `lastUsedAt`, optional `expiresAt`, and `revokedAt`.

Tasks:

- [ ] Generate cryptographically random API keys with sufficient entropy.
- [ ] Return the plaintext key only once at creation/rotation; never store it or show it again.
- [ ] Hash API keys before storage and compare hashes safely during authentication.
- [ ] Associate each key with one masjid and an explicit set of scopes.
- [ ] Add revocation and optional expiration checks.
- [ ] Update `lastUsedAt` without creating excessive write contention (directly, asynchronously or via an appropriate sampling strategy).
- [ ] Ensure revoked, expired, disabled-tenant or invalid keys are rejected.
- [ ] Do not log full API keys, passwords, session tokens or authorization headers.
- [ ] Avoid using a partner API key as the browser's long-lived admin login credential.

### Legacy authentication transition

- [ ] Identify all existing code paths that depend on `ADMIN_PASSWORD` and the `X-API-Key` header.
- [ ] If backward compatibility is required, keep a temporary, explicitly configured legacy mode for the existing masjid only.
- [ ] Do not allow the shared legacy key to select arbitrary tenant IDs.
- [ ] Document a removal date/condition and remove the legacy guard after clients have migrated.

### Acceptance criteria

- [ ] Each masjid has a unique API key that cannot authenticate as another masjid.
- [ ] One masjid's API key cannot call platform-admin operations.
- [ ] API key rotation can occur without exposing the old key or requiring the database to store plaintext secrets.
- [ ] Admin passwords and API keys are never returned by read/list endpoints or included in logs.

---

## MMB-07 — Implement role and permission guards

**Priority:** P0  
**Goal:** Enforce the intended separation between platform administrators and partner masjid administrators.

### Recommended permission matrix

| Resource / action                      |       Platform admin | Masjid admin |             Tenant API key |
| -------------------------------------- | -------------------: | -----------: | -------------------------: |
| Create/update/disable masjid           |                  Yes |           No |                         No |
| Create/disable admin accounts          |                  Yes |      No (v1) |                         No |
| Create/revoke API credentials          |                  Yes |      No (v1) |                         No |
| Read own schedule                      |                  Yes |          Yes |   Yes, with schedule scope |
| Read own Iqama rules                   |                  Yes |          Yes |  Only with permitted scope |
| Create/update own Iqama rules          |                  Yes |          Yes |              No by default |
| Manage own prayer overrides            |                  Yes |          Yes |              No by default |
| Manage own Eid configuration           |                  Yes |          Yes |              No by default |
| Read active Adhan rules                |                  Yes |          Yes | Only if explicitly exposed |
| Change Adhan rules                     |                  Yes |           No |                         No |
| Read Hijri month-end decisions         |                  Yes |          Yes | Only if explicitly exposed |
| Change Hijri month-end decisions       |                  Yes |           No |                         No |
| Clear all cache / platform maintenance |                  Yes |           No |                         No |
| Read another masjid's data             | Yes, when authorized |           No |                         No |

### Tasks

- [ ] Implement explicit role and permission decorators/guards (or an equivalent central authorization policy).
- [ ] Separate authentication from authorization: a valid API key does not automatically grant admin permissions.
- [ ] Apply role checks to every platform administration route.
- [ ] Apply tenant ownership checks to every masjid admin route.
- [ ] Ensure tenant API keys have narrowly defined scopes and cannot write admin configuration unless a future use case explicitly allows it.
- [ ] Return consistent `401` for unauthenticated requests and `403` for authenticated but unauthorized requests, while considering `404` for cross-tenant resource IDs to avoid revealing whether another tenant's record exists.
- [ ] Add tests for each permission boundary.

### Acceptance criteria

- [ ] A masjid admin can manage only their own allowed configuration.
- [ ] A masjid admin cannot mutate Adhan or Hijri month-end policy.
- [ ] A masjid admin cannot access platform administration or global cache operations.
- [ ] Authorization is enforced in backend routes/services, not dependent on UI visibility.

---

## MMB-08 — Scope all admin APIs and database access

**Priority:** P0  
**Goal:** Eliminate cross-tenant data access throughout the API.

### Tasks

- [ ] Inventory every controller, route, service, resolver, repository and helper that reads or writes tenant-owned data.
- [ ] Update list queries to include `where: { masjidId: tenantContext.masjidId, ... }`.
- [ ] Update `findUnique`/ID-based operations so ownership is checked as part of the query where possible (or immediately verified before returning/updating the record).
- [ ] Update create operations to set `masjidId` from trusted tenant context, not from DTO input.
- [ ] Update update/delete operations so a record ID belonging to another masjid is not modified.
- [ ] Update `OverrideService.assertNoOverlap` and raw SQL queries (`getOverridesForRange`, `findOverlaps` using `prisma.$queryRaw`) to filter by `masjidId`, and fix `PATCH /api/v1/admin/overrides/:id` to reject soft-deleted overrides (`deletedAt !== null`).
- [ ] Scope `DELETE /api/v1/admin/overrides` (`clearAllOverrides`) to the current masjid and ensure it invalidates only that masjid's cache (never calling global `cacheManager.clear()`).
- [ ] Scope Iqama rule history/version queries, `latestVersionId()`, preview endpoints, and in-memory `previewTokens` in `IqamaRulesService` to the current masjid.
- [ ] Split Eid (`SpecialPrayer`) writes out of `POST /api/v1/hijri-calendar/override` into dedicated masjid-scoped Eid endpoints, and scope all Eid list/create/update/delete operations to the current masjid.
- [ ] Scope Qiyam reads/writes if Qiyam remains tenant-configurable.
- [ ] Review all endpoints outside `AdminController`; public schedule and calendar endpoints must also resolve the appropriate tenant configuration.
- [ ] Review all direct Prisma calls in the codebase; do not assume controllers are the only access path.
- [ ] For operations involving multiple rows, use database transactions where a partial update could leave configuration inconsistent.
- [ ] Use a common repository/service helper where it makes tenant scoping easier to audit, but do not hide important authorization behavior behind opaque magic.

### Acceptance criteria

- [ ] No tenant-owned table is queried without a tenant predicate except in explicitly authorized platform-wide maintenance operations.
- [ ] A tenant cannot read, update, delete or infer the existence of another tenant's private configuration through an ID-based endpoint.
- [ ] All preview, history, overlap and cache invalidation paths use the same tenant boundary as the main CRUD route.

---

## MMB-09 — Make schedule generation tenant-aware

**Priority:** P0  
**Goal:** Build each masjid's schedule using that masjid's location, timezone and tenant-owned configuration.

### Tasks

- [ ] Refactor `ScheduleBuilderService`, `AdhanAdapter`, `IqamaRulesService`, and `AdhanConfigService` so latitude, longitude, and timezone are not captured once from global application configuration in their constructors.
- [ ] Pass a `Masjid` context (or a strongly typed schedule context) into schedule generation, `AdhanAdapter`, rule/config services, and `HijriCalendarController` / `CalendarOverrideService` (replacing bare `dayjs()` calls that currently assume UTC under `TZ=UTC`).
- [ ] Update `AdhanAdapter` calls to use the tenant's latitude, longitude and timezone-aware local date.
- [ ] Remove runtime dependence on one global `MASJID_LATITUDE`, `MASJID_LONGITUDE` and `MASJID_TIMEZONE` for tenant schedule generation.
- [ ] Keep a controlled development/test default only where appropriate; production requests must resolve an actual masjid record.
- [ ] Load Iqama rule versions for the current masjid only.
- [ ] Load prayer overrides for the current masjid only.
- [ ] Load Eid/SpecialPrayer configuration for the current masjid only.
- [ ] Load Qiyam configuration for the current masjid only, if applicable.
- [ ] Load centrally governed Adhan configuration and Hijri month-end decisions according to the approved v1 governance model.
- [ ] Verify all date calculations and effective-date comparisons use the masjid's IANA timezone, including daylight-saving transitions.
- [ ] Update schedule preview/build options so preview rules cannot accidentally mix stored versions from another tenant.
- [ ] Review any helper that formats Hijri dates or computes Eid fallback dates. Decide whether a central month-end adjustment should affect the displayed Hijri date, the calculated Eid date, or both, and make behavior consistent and documented.
- [ ] Revisit the current hardcoded Eid fallback times (`07:00` and `08:30`). Prefer an explicit “Eid configuration missing” state/metadata or a validated platform-approved fallback. Do not silently imply that placeholder times have been configured by the masjid.

### Acceptance criteria

- [ ] The same requested date can produce different raw prayer and Iqama times for masjids in different locations/timezones.
- [ ] Schedule output for a masjid uses only that masjid's Iqama rules, overrides, Eid and Qiyam configuration.
- [ ] Centrally governed Adhan and Hijri settings are applied consistently according to the approved effective-date policy.
- [ ] Preview and normal schedule endpoints produce consistent results for the same tenant and inputs.
- [ ] Existing first-masjid schedule output is preserved, except for intentional documented changes.

---

## MMB-10 — Make schedule cache tenant-aware

**Priority:** P0  
**Goal:** Ensure one masjid can never receive another masjid's cached schedule.

### Tasks

- [ ] Change schedule cache keys to include tenant identity and two-level cache epochs, for example `schedule:${masjidId}:g${globalPolicyVersion}:t${tenantVersion}:${yearMonth}`, so both single-masjid wipes (`clearAllOverrides`, `saveQiyamConfig`, masjid location/timezone edits) and platform-wide Adhan/Hijri updates are O(1) without prefix scans or wiping other tenants.
- [ ] Include the same tenant-and-epoch key in the in-flight build map as well as the persistent cache key.
- [ ] Increase or configure the `CacheModule` `max: 100` entry limit in `src/app.module.ts` so multiple masjids and 365-day previews do not thrash the in-memory cache.
- [ ] Update cache lookup, cache set and cache deletion paths to use the same key builder.
- [ ] Change `invalidateCache` to accept tenant context for tenant-owned changes.
- [ ] Invalidate only the affected masjid's relevant months when its Iqama rules, overrides, Eid or Qiyam configuration changes.
- [ ] Define platform-wide invalidation behavior for changes to shared Adhan or Hijri month-end policy; invalidate all affected tenant schedule entries or version the cache key by shared-policy version.
- [ ] Ensure in-flight schedule builds are cancelled/suppressed correctly when invalidation happens during a build, per the existing race-protection intent.
- [ ] Ensure a tenant cannot request cache invalidation for another masjid.
- [ ] Add tests where two masjids request the same `yearMonth` and receive independent results.

### Acceptance criteria

- [ ] Cache and in-flight keys cannot collide across masjids.
- [ ] Updating Masjid A's settings does not clear or alter Masjid B's tenant-specific cache unless a platform-wide policy change requires it.
- [ ] Updating a shared Adhan/Hijri policy cannot leave stale schedules served to tenants.
- [ ] Concurrent requests and invalidation do not write stale data back into a tenant's cache.

---

## MMB-11 — Protect centrally governed Adhan and Hijri settings

**Priority:** P0  
**Goal:** Allow partner admins to see the rules currently applied to their schedules while reserving changes for platform administrators.

### Ownership in v1

Treat these records as platform-governed/shared:

- `AdhanConfigVersion`
- `AdhanConfigPeriod`
- `CalendarOverride`

The final ownership decision must be recorded in MMB-01. If the product decision changes, revise the schema and authorization plan before implementation.

### Tasks

- [ ] Inventory existing read and write endpoints for Adhan configuration and calendar overrides.
- [ ] Ensure partner masjid administrators have read-only endpoints for the active Adhan configuration and relevant effective periods.
- [ ] Ensure partner admins can retrieve the current Hijri month-length decision and whether it is manually overridden, if those fields are already represented by the model.
- [ ] Protect every Adhan configuration create/update/delete endpoint with a platform-admin-only permission.
- [ ] Split `POST /api/v1/hijri-calendar/override` so it only mutates platform-owned `CalendarOverride` (and never masjid-owned `SpecialPrayer` Eid records), and protect every Hijri month-end/calendar override create/update/delete endpoint with a platform-admin-only permission.
- [ ] Do not rely on route names or hidden UI controls; backend authorization must reject partner write attempts.
- [ ] Include effective dates, relevant settings and source/decision metadata in read responses where available, but do not expose secrets or internal-only fields.
- [ ] Ensure platform admin changes are audited and trigger appropriate schedule cache invalidation.
- [ ] Confirm centrally managed effective dates are interpreted against each tenant's local calendar date.
- [ ] Add explicit behavior for a missing or invalid global configuration. Avoid silent fallback that could conceal a platform configuration problem.

### Acceptance criteria

- [ ] Partner masjid admins can inspect the active Adhan rules and relevant Hijri month-end decisions.
- [ ] Partner admins receive `403` (or the documented authorization response) when attempting to change either setting, including by calling endpoints directly.
- [ ] Platform admins can continue managing these settings.
- [ ] A platform change is reflected in schedules after the relevant cache invalidation/version change.

---

## MMB-12 — Add masjid provisioning and default configuration

**Priority:** P0  
**Goal:** Let platform administrators create a tenant and issue credentials without manual database editing.

For the first release this can be a protected service, seed/CLI command or internal-only endpoint; a public onboarding flow is not required.

### Tasks

- [ ] Implement a platform-admin-only masjid creation operation.
- [ ] Require masjid name, unique slug, latitude, longitude and timezone; address may be optional.
- [ ] Validate the resolved coordinates/timezone before activating the tenant.
- [ ] Create an initial valid Iqama rule version for the new masjid using an approved default/template.
- [ ] Create any required tenant configuration defaults, or explicitly mark optional configuration as not yet configured.
- [ ] Do not create fake Eid prayer times as if they were confirmed. Leave Eid unconfigured or use a clearly documented policy-approved default.
- [ ] Create the first masjid admin account with a one-time temporary password or invitation/reset flow.
- [ ] Generate a unique API key and display it only once to the platform admin provisioning the masjid.
- [ ] Make provisioning transactional where supported; do not leave an active tenant with no required baseline configuration or usable credentials.
- [ ] Add an activation/deactivation operation and define what happens to API access for inactive masjids.
- [ ] Ensure deactivation does not delete tenant data.

### Acceptance criteria

- [ ] A platform admin can provision a new masjid without direct database editing.
- [ ] The new masjid has a valid location/timezone and usable baseline Iqama configuration.
- [ ] The created admin account and API key are associated only with that masjid.
- [ ] The API key is shown once and cannot be retrieved later in plaintext.

---

## MMB-13 — Add audit logging

**Priority:** P1  
**Goal:** Make configuration changes traceable to a specific administrator and masjid.

### Suggested audit record

- `id`
- `actorAdminAccountId` (nullable only for system/automated actions, with an explicit actor type)
- `actorRole`
- `masjidId` (target tenant; nullable for platform-wide actions)
- `action` (for example `IQAMA_RULE_CREATED`, `OVERRIDE_UPDATED`, `EID_CONFIG_DELETED`, `ADHAN_CONFIG_UPDATED`)
- `resourceType` and `resourceId`
- `before` and `after` snapshots or a safe structured diff
- `createdAt`
- Optional request/correlation ID and source metadata suitable for operational investigation

### Tasks

- [ ] Add an append-only audit model/service.
- [ ] Record actor identity and target masjid for every successful configuration mutation (and populate existing `createdBy` columns on `IqamaRuleVersion`, `AdhanConfigVersion`, and `AdhanConfigPeriod` with the authenticated actor).
- [ ] Record platform-wide Adhan and Hijri changes with a platform actor and affected scope.
- [ ] Record masjid creation, activation/deactivation, admin account changes and API credential creation/revocation.
- [ ] Record before/after values or a structured diff for configuration changes.
- [ ] Never record passwords, password hashes, plaintext API keys, session tokens or authorization headers.
- [ ] Ensure tenant admins cannot alter or delete audit records.
- [ ] Define retention and backup expectations.
- [ ] Ensure failed authorization attempts are handled by security logging without leaking secret values.

### Acceptance criteria

- [ ] Every successful configuration change can be attributed to an actor and target masjid (or platform scope).
- [ ] Audit entries are not editable through tenant APIs.
- [ ] Secret material is not written to audit records or application logs.

---

## MMB-14 — Harden validation and operational behavior

**Priority:** P1  
**Goal:** Make tenant behavior predictable and safe in production.

### Tasks

- [ ] Validate IANA timezone identifiers at masjid create/update time and handle invalid values clearly.
- [ ] Define whether location/timezone changes take effect immediately or from a specific effective date. For v1, immediate effect is simplest; if chosen, invalidate all cached schedules for that masjid.
- [ ] Ensure local date parsing does not depend on the API server's operating-system timezone.
- [ ] Validate all configured time strings and date ranges using the existing DTO validation conventions.
- [ ] Enforce tenant-specific uniqueness and overlap rules at the service/database level.
- [ ] Define API behavior for inactive masjids and revoked/expired API keys.
- [ ] Add request rate limits for login and API-key endpoints.
- [ ] Add structured logs with request ID, actor ID, masjid ID and route, while excluding credentials and sensitive payloads.
- [ ] Add health/diagnostic checks for missing masjid location, invalid timezone and missing required Iqama rules.
- [ ] Review fallback behavior for missing Adhan/Iqama/Eid settings and return explicit, actionable errors or status metadata.
- [ ] Ensure platform-wide configuration changes trigger global or version-based schedule cache invalidation.
- [ ] Document backup and restore expectations for the database and credential secrets (only hashes are stored in the database).

### Acceptance criteria

- [ ] Invalid tenant configuration is rejected before it can produce an incorrect schedule.
- [ ] Inactive tenants and revoked credentials cannot access protected APIs.
- [ ] Logs support troubleshooting by tenant without disclosing secret data.
- [ ] Tenant location/timezone changes cannot leave old cached schedules being served.

---

## MMB-15 — Add tenant-isolation and regression tests

**Priority:** P0  
**Goal:** Prove the most important security and correctness guarantees before onboarding external masjids.

### Test fixtures

Create at least two test masjids with deliberately different:

- Coordinates and timezones.
- Iqama rule versions.
- Prayer-time overrides.
- Eid dates and prayer times.
- Qiyam configuration if applicable.

Create separate masjid admin accounts and API credentials, plus one platform admin.

### Authentication and authorization tests

- [ ] Masjid A credentials authenticate as Masjid A only.
- [ ] Masjid B credentials authenticate as Masjid B only.
- [ ] A tenant cannot switch identity by changing `masjidId` in a JSON body, query parameter, route, or header.
- [ ] A masjid admin cannot call platform-admin routes.
- [ ] A masjid admin cannot modify Adhan configuration or Hijri month-end decisions.
- [ ] A masjid admin can read the centrally governed Adhan/Hijri information allowed by policy.
- [ ] Revoked, expired and inactive-tenant credentials are rejected.
- [ ] Password login failures do not disclose whether a username exists.

### Data isolation tests

- [ ] Masjid A cannot list Masjid B's overrides.
- [ ] Masjid A cannot fetch/update/delete Masjid B's override by guessing its ID.
- [ ] Masjid A cannot read or modify Masjid B's Iqama rule versions.
- [ ] Masjid A cannot read or modify Masjid B's Eid or Qiyam configuration.
- [ ] Override overlap validation is independent between tenants.
- [ ] Preview and history endpoints are tenant-scoped.
- [ ] Platform admin operations are correctly scoped and audited.

### Schedule and cache tests

- [ ] Same month requested by two masjids is built using each masjid's own coordinates and timezone.
- [ ] Different tenant Iqama rules and overrides appear only in the correct schedule.
- [ ] Same `yearMonth` for two masjids produces different cache entries.
- [ ] Updating Masjid A invalidates only Masjid A's affected schedule cache.
- [ ] Updating shared Adhan/Hijri configuration refreshes schedules for all affected tenants.
- [ ] Concurrent requests for the same tenant/month share work safely; requests for different tenants never share in-flight work.
- [ ] Daylight-saving transitions and local-midnight boundaries are covered for at least one applicable timezone.
- [ ] Existing single-masjid schedule regression fixtures continue to pass.

### Acceptance criteria

- [ ] All P0 security and schedule-isolation tests pass in CI.
- [ ] The test suite includes positive and negative cases; it does not only confirm that authorized requests succeed.
- [ ] A documented test run is part of the release checklist.

---

## MMB-16 — Update backend API and operations documentation

**Priority:** P1  
**Goal:** Make the new backend contract clear to internal operators and API integrators.

### Tasks

- [ ] Document the authentication methods: administrator login/session and masjid-scoped API key.
- [ ] Document how API keys are generated, rotated, revoked and scoped.
- [ ] Document which routes are tenant-scoped and which require platform-admin privileges.
- [ ] Document how schedule requests resolve a masjid (API credential identity, and slug behavior if applicable).
- [ ] Document the permission matrix and the centrally governed Adhan/Hijri read-only behavior.
- [ ] Document required masjid fields and timezone format.
- [ ] Update API endpoint documentation, request/response examples, and error responses (note: `@nestjs/swagger` is not currently installed; add Swagger setup separately only if desired).
- [ ] Update `README.md`, `AGENTS.md`, and `.kiro/steering/*.md` to reflect multi-tenant rules, endpoints, and environment variables.
- [ ] Document the data migration procedure, backup requirement and rollback strategy.
- [ ] Update environment variable documentation and remove or mark obsolete the single-masjid location variables for production tenant requests.
- [ ] Document provisioning, deactivation, key revocation and common troubleshooting steps.
- [ ] Document cache invalidation behavior for tenant-owned versus platform-wide changes.

### Acceptance criteria

- [ ] An internal operator can provision a tenant and revoke its credentials using the documented backend process.
- [ ] An API integrator can understand how to authenticate and which data belongs to their masjid.
- [ ] Deployment and migration steps are reproducible in a clean environment.

---

# 5. Suggested backend API shape

The exact paths should follow existing controller conventions, but the responsibilities should be explicit. This is a suggested contract, not a claim that these routes already exist.

| Method         | Suggested route                                                                                             | Access                                      | Purpose                                                                               |
| -------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------- |
| `POST`         | `/api/v1/auth/login`                                                                                        | Public, rate-limited                        | Authenticate a human admin                                                            |
| `POST`         | `/api/v1/auth/logout`                                                                                       | Authenticated admin                         | End session                                                                           |
| `GET`          | `/api/v1/admin/me`                                                                                          | Authenticated admin                         | Return current actor and masjid context                                               |
| `POST`         | `/api/v1/platform/masjids`                                                                                  | Platform admin                              | Provision a masjid                                                                    |
| `GET`          | `/api/v1/platform/masjids`                                                                                  | Platform admin                              | List masjids                                                                          |
| `PATCH`        | `/api/v1/platform/masjids/:id`                                                                              | Platform admin                              | Update location, timezone, name or active status                                      |
| `POST`         | `/api/v1/platform/masjids/:id/admins`                                                                       | Platform admin                              | Create a masjid admin account                                                         |
| `POST`         | `/api/v1/platform/masjids/:id/api-credentials`                                                              | Platform admin                              | Generate a masjid API key                                                             |
| `POST`         | `/api/v1/platform/api-credentials/:id/revoke`                                                               | Platform admin                              | Revoke a key                                                                          |
| `GET`          | `/api/v1/admin/iqama-rules`                                                                                 | Masjid admin / platform admin               | Read this masjid's Iqama rules                                                        |
| `POST` / `PUT` | `/api/v1/admin/iqama-rules/preview`, `/api/v1/admin/iqama-rules/base`                                       | Masjid admin for own tenant; platform admin | Preview and append new Iqama rule versions (append-only)                              |
| CRUD           | Existing `/api/v1/admin/overrides` routes                                                                   | Masjid admin for own tenant; platform admin | Manage this masjid's prayer overrides                                                 |
| CRUD           | New `/api/v1/admin/eid-prayers` routes                                                                      | Masjid admin for own tenant; platform admin | Manage this masjid's Eid configuration (split from `/api/v1/hijri-calendar/override`) |
| `GET`          | `/api/v1/admin/adhan-config`                                                                                | Masjid admin / platform admin               | Read active Adhan rules                                                               |
| `GET`          | `/api/v1/admin/governance/hijri-calendar`                                                                   | Masjid admin / platform admin               | Read current month-end decisions                                                      |
| Write          | Existing Adhan (`/api/v1/admin/adhan-config/*`) & calendar (`/api/v1/hijri-calendar/override`) write routes | Platform admin only                         | Change platform-governed configuration                                                |

For tenant API keys, prefer an endpoint that resolves the masjid from the key rather than trusting a caller-supplied tenant ID. If a slug is present in the public URL, verify it matches the key's masjid.

---

# 6. Recommended implementation order

The tasks above can be delivered in the following dependency order:

1. **Design and data foundation:** MMB-01, MMB-02, MMB-03.
2. **Safe migration:** MMB-04.
3. **Identity and authorization:** MMB-05, MMB-06, MMB-07.
4. **Tenant isolation:** MMB-08.
5. **Schedule correctness:** MMB-09, MMB-10, MMB-11.
6. **Provisioning and operations:** MMB-12, MMB-13, MMB-14, MMB-16.
7. **Release validation:** MMB-15 (tests should be written alongside every task, then run as a full gate before release).

Do not postpone tenant-isolation tests until the end. Add tests as each model, guard and service is changed.

---

# 7. Definition of done for the first partner-masjid backend release

The backend is ready for a controlled partner pilot only when all of the following are true:

- [ ] The existing masjid is represented as a tenant and its data has been migrated and verified.
- [ ] A platform admin can provision a second masjid with a distinct location and timezone.
- [ ] Each masjid has a distinct administrator login and API credential.
- [ ] Admin sessions and API credentials resolve the correct tenant on the server.
- [ ] Every tenant-owned read/write/preview/history/validation path is scoped to that tenant.
- [ ] Schedule generation uses the selected tenant's location, timezone and Iqama/Eid configuration.
- [ ] Cache and in-flight build state are isolated per tenant.
- [ ] Partners can read centrally governed Adhan and Hijri settings but cannot modify them.
- [ ] Platform-wide changes invalidate or version affected tenant schedules correctly.
- [ ] Audit history identifies the actor and target masjid for configuration changes.
- [ ] Cross-tenant access tests, authentication tests and existing single-masjid regression tests pass.
- [ ] The migration, provisioning, credential revocation and recovery procedures are documented.

**Release rule:** Do not onboard external masjids while any P0 item is incomplete or any cross-tenant isolation test is failing.

---

## 8. Notes for future follow-up (not part of v1 backend scope)

- Per-masjid Adhan policy profiles, if partners eventually need different calculation methods or offsets.
- Per-masjid Hijri calendar policy profiles, if partners follow different moon-sighting authorities.
- Partner self-service password reset and administrator management.
- Multiple named API keys per masjid with finer-grained scopes, expiration and usage reporting.
- PostgreSQL migration and managed database operations if the pilot's concurrency or reliability requirements outgrow SQLite.
- Rate limits and quotas per API credential or tenant.
- Tenant-level data export, deletion and retention workflows.
- Platform-level reporting across tenants.


## Confirmed v1 decisions and PR #19 implementation notes

- Tenant 1 is Masjid al-Hidayah (49.2652047, -122.7878735; America/Vancouver).
- AdhanConfigVersion, AdhanConfigPeriod and CalendarOverride remain platform-owned and shared. Effective dates use each tenant's local calendar date.
- IqamaRuleVersion, Override, SpecialPrayer and QiyamConfig are tenant-owned.
- Legacy public schedule/Hijri endpoints remain bound to tenant 1. Partner schedule requests use the partner API-key route; tenant IDs are never selected from request bodies.
- Human admin sessions and machine API keys are separate credentials. API keys are read-only and hashed at rest.
- Migration and bootstrap instructions are in README. Remaining P0 work is tracked above; this implementation is not yet partner-pilot approval.
