# Multi-Masjid API and Admin Portal

## Findings, Recommendations, and Proposed Implementation Plan

**Repositories reviewed**

- [iqama-engine](https://github.com/abudayah/iqama-engine) — NestJS REST API, schedule generation, rules, and data layer.
- [iqama-ui](https://github.com/abudayah/iqama-ui) — React admin interface and related UI.

**Purpose**
Enable other masjids to use the Iqama Engine APIs and admin pages without giving them access to the public widget or mobile-facing screens. The first release should use manually provisioned accounts and API credentials, with the partner masjid providing its location and the platform team controlling centrally governed settings.

> **Review note:** This document records the findings and recommendations from the repository review. File paths and implementation details should be revalidated against the current default branches before development begins, as the repositories may change.

---

## 1. Executive summary

The recommended direction is to extend the existing application into a **multi-tenant, multi-masjid platform**, rather than deploying a separate copy for each masjid.

The existing engine and UI already provide a useful foundation. The UI has Iqama rules administration, previews, version history, and configuration views. The engine already generates schedules and supports overrides and special prayers. The main architectural gap is that important configuration, authentication, database queries, and caching currently behave as though there is only one masjid.

The highest-priority work is therefore to introduce a masjid/tenant identity throughout the API and data layer, then apply role-based permissions to the existing admin UI.

### Recommended first-release experience

1. A platform administrator manually creates a partner masjid.
2. The platform administrator enters or confirms the masjid's location.
3. The system creates the masjid's record, initial configuration, admin account, and API credential.
4. The platform team provides the partner with its admin login and API key through a secure channel.
5. The partner administrator signs in to the existing admin portal.
6. The partner can manage its own Iqama settings and Eid prayer details.
7. The partner can view Adhan and Hijri-calendar rules, but cannot change centrally governed settings.
8. The platform administrator retains control over partner accounts and platform-wide configuration.

The public widget and mobile screens are **out of scope** for this phase.

---

## 2. Product scope and administrator roles

Use two initial administrator roles:

- **Platform super admin:** Your masjid/platform administrators. They manage partner masjids and centrally governed settings.
- **Partner masjid admin:** An administrator limited to their own masjid's permitted settings and data.

### Proposed permission matrix

| Capability                                            | Platform super admin | Partner masjid admin |
| ----------------------------------------------------- | :------------------: | :------------------: |
| Create, edit, activate, or deactivate masjid profiles |         Yes          |          No          |
| View prayer schedules                                 |     All masjids      |      Own masjid      |
| Customize Iqama rules                                 |         Yes          |      Own masjid      |
| Manage Iqama overrides                                |         Yes          |      Own masjid      |
| Configure Eid prayers                                 |         Yes          |      Own masjid      |
| View Adhan calculation rules                          |         Yes          |    Yes, read-only    |
| Change Adhan calculation rules                        |         Yes          |          No          |
| View Hijri calendar/month status                      |         Yes          |    Yes, read-only    |
| Adjust Hijri month length or month-end decisions      |         Yes          |          No          |
| Manage partner admin accounts                         |         Yes          |    No, initially     |
| Create, rotate, or revoke partner API credentials     |         Yes          |    No, initially     |
| View or manage other masjids                          |         Yes          |          No          |
| Clear global cache                                    |         Yes          |          No          |

**Authorization must be enforced by the backend.** Hiding a button or page in React is not a security control. A partner must be denied when it calls a restricted endpoint directly, even if it manually constructs an HTTP request.

For partner admins, show centrally governed sections as explicitly read-only. This gives them visibility into the rules without implying that they can edit them.

---

## 3. Repository findings

The following findings describe the architecture identified during the review. They explain why multi-masjid support requires changes in several parts of the engine, not just a new login page.

### 3.1 Location and timezone are application-wide

The engine currently reads location settings from environment variables, including:

- `MASJID_LATITUDE`
- `MASJID_LONGITUDE`
- `MASJID_TIMEZONE`

The schedule builder initializes its timezone from this application-level configuration, and several other services do the same: `AdhanAdapter` captures global latitude, longitude, and timezone in its constructor; `IqamaRulesService` and `AdhanConfigService` capture the global timezone (and `AdhanConfigService.getConfig()` reads global coordinates for `recommendedHighLatitudeRule`); and `HijriCalendarController` / `CalendarOverrideService` call bare `dayjs()` (UTC under `TZ=UTC`) instead of resolving a masjid timezone. That is suitable for a single masjid, but it cannot independently calculate schedules or "today" boundaries for multiple masjids in different locations and timezones.

**Recommendation:** Store latitude, longitude, and an IANA timezone on each masjid record. Pass the selected masjid's location and timezone context into schedule generation, `AdhanAdapter`, rule/config services, and Hijri date helpers. Do not rely on one global location or process timezone for tenant-specific schedules.

Relevant code references:

- [`iqama-engine/.env.example`](https://github.com/abudayah/iqama-engine/blob/main/.env.example)
- [`schedule-builder.service.ts`](https://github.com/abudayah/iqama-engine/blob/main/src/schedule-builder/schedule-builder.service.ts)
- [`adhan.adapter.ts`](https://github.com/abudayah/iqama-engine/blob/main/src/adhan/adhan.adapter.ts)
- [`iqama-rules.service.ts`](https://github.com/abudayah/iqama-engine/blob/main/src/iqama-rules/iqama-rules.service.ts)
- [`adhan-config.service.ts`](https://github.com/abudayah/iqama-engine/blob/main/src/adhan-config/adhan-config.service.ts)
- [`hijri-calendar.controller.ts`](https://github.com/abudayah/iqama-engine/blob/main/src/hijri-calendar/hijri-calendar.controller.ts)

### 3.2 Authentication is currently global

The current `ApiKeyGuard` compares the supplied `X-API-Key` against a server-wide `ADMIN_PASSWORD` environment value. The admin controller uses this guard, and the reviewed implementation does not establish a partner identity or masjid-specific role.

**Recommendation:** Replace the shared global credential model for partner access with individual admin accounts and masjid-scoped API credentials. Keep platform super-admin authentication separate from partner authentication.

Relevant code references:

- [`api-key.guard.ts`](https://github.com/abudayah/iqama-engine/blob/main/src/auth/api-key.guard.ts)
- [`admin.controller.ts`](https://github.com/abudayah/iqama-engine/blob/main/src/admin/admin.controller.ts)

### 3.3 Tenant-specific records are not yet scoped by masjid

The reviewed Prisma schema includes configuration/data models such as:

- `Override`
- `CalendarOverride`
- `SpecialPrayer`
- `QiyamConfig`
- `IqamaRuleVersion`
- `AdhanConfigVersion`
- `AdhanConfigPeriod`

The reviewed implementation accesses these records without a `masjidId` tenant boundary. The schedule builder also retrieves rule versions, Eid/special-prayer data, Qiyam config, and overrides globally. Additionally:

- `OverrideService` uses raw SQL (`$queryRaw`) for SQLite date-prefix comparisons (`getOverridesForRange`, `findOverlaps`), which must explicitly include `masjidId`.
- `IqamaRulesService` keeps single-use confirmation tokens (`previewTokens`) in an in-memory map keyed only by token ID and checks a global `latestVersionId()`; both must be bound to `masjidId`.
- `POST /api/v1/hijri-calendar/override` currently bundles platform-owned `CalendarOverride` writes and masjid-owned `SpecialPrayer` (Eid) writes into a single endpoint, with no standalone Eid write route. That endpoint must be split so partners can manage Eid prayers without mutating `CalendarOverride`.

**Recommendation:** Add a tenant relationship to every record that is owned by an individual masjid, then scope every relevant read, write, update, delete, raw SQL query, preview token, and history query to the authenticated masjid. Centrally governed configuration should be modeled separately or explicitly designated as platform-owned.

Relevant code references:

- [`prisma/schema.prisma`](https://github.com/abudayah/iqama-engine/blob/main/prisma/schema.prisma)
- [`schedule-builder.service.ts`](https://github.com/abudayah/iqama-engine/blob/main/src/schedule-builder/schedule-builder.service.ts)
- [`override.service.ts`](https://github.com/abudayah/iqama-engine/blob/main/src/override/override.service.ts)
- [`hijri-calendar.controller.ts`](https://github.com/abudayah/iqama-engine/blob/main/src/hijri-calendar/hijri-calendar.controller.ts)

### 3.4 Schedule caching is currently not tenant-specific

The reviewed schedule builder constructs a cache key in the form:

```ts
const cacheKey = `schedule:${yearMonth}`;
```

This key does not distinguish between masjids. If multiple masjids request the same month, they could collide in the cache once the engine is made multi-tenant.

**Recommendation:** Include the masjid identity in the cache key, for example:

```ts
const cacheKey = `schedule:${masjidId}:${yearMonth}`;
```

Cache invalidation must also be tenant-scoped. A partner updating its Iqama settings, clearing its overrides, or updating Qiyam config must not call `cacheManager.clear()` and wipe another masjid's cached schedule. Because `cache-manager` does not natively support prefix deletion across stores, consider embedding a two-level cache epoch in the key (e.g., `schedule:${masjidId}:g${globalPolicyVersion}:t${tenantVersion}:${yearMonth}`) so both tenant-wide and platform-wide invalidations are O(1) and race-safe. Also review the `max: 100` entry cap in `src/app.module.ts`, which will thrash once multiple masjids and 365-day previews share the same in-memory cache.

Relevant code references:

- [`schedule-builder.service.ts`](https://github.com/abudayah/iqama-engine/blob/main/src/schedule-builder/schedule-builder.service.ts)
- [`app.module.ts`](https://github.com/abudayah/iqama-engine/blob/main/src/app.module.ts)

### 3.5 The UI currently stores the API key in browser local storage

The reviewed `config-store.ts` stores the API key in local storage. This may be tolerable for a limited local development workflow, but it is not a good default for distributing long-lived partner admin credentials in a browser application.

**Recommendation:** Use username/password login for the browser portal and exchange the credentials for a secure session. Prefer a server-managed session with an `HttpOnly`, `Secure`, appropriately configured `SameSite` cookie. Keep API keys for server-to-server integrations and other clients that can protect secrets.

Note two backend prerequisites when introducing cookie sessions and new auth guards:

- `src/app.setup.ts` currently configures CORS with `credentials: false` and allows `origin: '*'`. Cookie-based browser auth requires `credentials: true` with explicit allowed origins, cookie parsing, and CSRF protection for state-changing requests.
- `src/throttle/throttle.config.ts` currently detects admin routes solely by checking `guards.includes(ApiKeyGuard)`. Update `isAdminRoute` to recognize the new session/role guards and add a dedicated, stricter rate limit for the login endpoint.

Do not place long-lived API credentials in `VITE_*` frontend environment variables or ship a shared master key to browser users.

Relevant code references:

- [`config-store.ts`](https://github.com/abudayah/iqama-ui/blob/main/src/store/config-store.ts)
- [`app.setup.ts`](https://github.com/abudayah/iqama-engine/blob/main/src/app.setup.ts)
- [`throttle.config.ts`](https://github.com/abudayah/iqama-engine/blob/main/src/throttle/throttle.config.ts)

### 3.6 The existing admin UI is reusable

The UI already contains useful administration functionality, including:

- Iqama rules editing.
- A 365-day schedule preview.
- Rule version history and effective dates.
- Explanations of always-applied rules.
- Ramadan/Eid-related administration.
- Adhan configuration views.

The best approach is to extend the existing React admin portal with tenant-aware navigation and permissions rather than creating a completely separate partner interface.

Relevant references:

- [iqama-ui repository](https://github.com/abudayah/iqama-ui)
- [`AdminPage.tsx`](https://github.com/abudayah/iqama-ui/blob/main/src/pages/AdminPage.tsx)

### 3.7 Global cache controls should not be exposed to partner admins

The current admin UI exposes a cache-clearing operation, and the reviewed backend operation clears the schedule cache globally.

**Recommendation:** Remove this operation from the partner admin experience. If cache refresh is needed for partner admins, provide a tenant-specific refresh operation that only affects the authenticated masjid. Retain global cache controls for platform super admins only.

Relevant references:

- [`AdminPage.tsx`](https://github.com/abudayah/iqama-ui/blob/main/src/pages/AdminPage.tsx)
- [`admin.controller.ts`](https://github.com/abudayah/iqama-engine/blob/main/src/admin/admin.controller.ts)

---

## 4. Partner masjid onboarding

Keep onboarding simple in the first release. It can be performed manually by your platform team; self-service registration is not required.

### Information required from a masjid

| Information     | Requirement       | Notes                                                    |
| --------------- | ----------------- | -------------------------------------------------------- |
| Masjid name     | Required          | Display name used in the admin portal and API            |
| Masjid location | Required          | Address or map location, confirmed by the platform admin |
| Latitude        | Derived/confirmed | Used for prayer-time calculation                         |
| Longitude       | Derived/confirmed | Used for prayer-time calculation                         |
| Timezone        | Derived/confirmed | Store as an IANA timezone, e.g. `America/Vancouver`      |

The partner should not need to choose calculation methods, manage Hijri month lengths, or understand technical configuration during onboarding unless your platform team explicitly decides otherwise.

### Information generated by the platform

- Unique masjid ID.
- Stable masjid slug or public identifier, if needed by API consumers.
- Partner admin username.
- Temporary or initial password, with a forced change/reset flow where feasible.
- Unique API key/credential.
- Initial Iqama rules and configuration version.
- Initial calendar and Eid configuration state.
- Account status (`active`/`inactive`).

Passwords and API keys should be delivered securely. Do not store or display plaintext passwords after creation. API keys should be shown only at creation/rotation time if the system stores only a hash.

---

## 5. Authentication, credentials, and tenant resolution

### 5.1 Browser admin authentication

Recommended initial flow:

1. Partner admin submits username and password to the login endpoint.
2. The backend verifies the password hash and account status.
3. The backend creates a session or short-lived access session.
4. The browser uses a secure cookie for authenticated admin requests.
5. The backend resolves the account's `masjidId` and role on each request.
6. The backend checks role permissions and tenant ownership before accessing data.

Use password hashing designed for password storage (for example, Argon2id or bcrypt with appropriate parameters). Add rate limiting and sensible login protections. Provide a password reset/rotation process before external rollout.

### 5.2 API credentials

Each partner masjid should have its own API credential. Credentials should be:

- Cryptographically random and sufficiently long.
- Associated with one masjid.
- Stored as a hash, not plaintext.
- Revocable and replaceable without changing the masjid ID.
- Optionally scoped by allowed API capabilities.
- Trackable through `createdAt`, `lastUsedAt`, `revokedAt`, and a non-secret display prefix or identifier.

A partner API credential must not grant access to admin-only operations unless that is an explicit, separately scoped requirement.

### 5.3 Tenant resolution and authorization

For admin requests, determine `masjidId` from the authenticated account/session. For API-key requests, determine it from the credential record. Do not trust a `masjidId` supplied by the client as the authorization boundary.

A partner-facing schedule URL may include a masjid slug for routing, for example:

```http
GET /api/v1/masjids/masjid-al-noor/schedule?date=2027-01-15
```

This is an illustrative endpoint shape, not a claim that the route currently exists. If the route includes a masjid identifier, the API must still verify that the credential is authorized to access that masjid.

### 5.4 Suggested initial data model

A conceptual starting point:

```ts
Masjid {
  id
  name
  slug
  latitude
  longitude
  timezone
  isActive
  createdAt
  updatedAt
}

AdminAccount {
  id
  masjidId       // nullable or separate account type for platform admins
  username
  passwordHash
  role
  isActive
  createdAt
  updatedAt
}

ApiCredential {
  id
  masjidId
  keyHash
  keyPrefix
  scopes
  lastUsedAt
  revokedAt
  createdAt
}
```

This is a conceptual model. The exact Prisma schema should follow the existing conventions and decide whether platform admins are represented in the same table with a distinct role or in a separate account model.

---

## 6. Tenant-aware data model and service layer

The central rule is: **every masjid-owned record must have an unambiguous tenant owner**.

Review every Prisma model and classify it as one of:

1. **Masjid-owned:** Each masjid can configure its own values. Add a `masjidId` relation.
2. **Platform-owned:** One centrally managed value applies to the platform or a defined group of masjids.
3. **Shared reference data:** A common read-only value that has no tenant ownership.

Likely masjid-owned records include Iqama rule versions, manual overrides, special/Eid prayers, and any per-masjid schedule configuration. The exact classification of Adhan and Hijri settings needs to reflect the governance policy you choose.

### Required service-layer changes

- Pass a resolved tenant context into services that read or write masjid-owned data.
- Add `masjidId` to Prisma `where` clauses for tenant-owned records.
- Scope updates and deletes by both record ID and `masjidId`.
- Scope history/version queries by `masjidId`.
- Prevent cross-tenant references when creating relations.
- Ensure background jobs, scheduled tasks, and cache refreshes also process the correct tenant.
- Consider database-level constraints and indexes that include `masjidId` where appropriate.

Do not rely solely on controller-level checks. Keep tenant scoping in the service/data-access layer so it is difficult for a future endpoint to accidentally omit the boundary.

---

## 7. Partner admin portal experience

Reuse the current React admin application. The partner portal should expose only the sections and actions that the partner role is authorized to use.

### Proposed partner navigation

| Section        | Partner access | Description                                                                      |
| -------------- | -------------- | -------------------------------------------------------------------------------- |
| Iqama          | Edit           | Manage the masjid's congregation-time rules and permitted overrides              |
| Ramadan & Eid  | Edit           | Manage Eid prayer schedule details and related partner-owned settings            |
| Adhan rules    | Read-only      | See the calculation rules applied to the masjid                                  |
| Hijri calendar | Read-only      | See the current calendar/month status and centrally selected decisions           |
| Account        | Limited        | View account/masjid identity and sign out; credential changes can be added later |

The partner portal should not expose platform-wide masjid management, credential administration, global cache clearing, or central rule editing.

### Iqama editing

Retain the existing Iqama rules editor, 365-day preview, version history, and effective-date behavior where possible. Ensure all previews are calculated with the partner masjid's own coordinates and timezone. Validate changes before saving and show the effective date and impact clearly.

### Read-only governance sections

For Adhan and Hijri pages:

- Display the currently applied values/rules.
- Explain in plain language what the rules mean.
- Identify whether values are centrally managed.
- Display the last-updated/effective date where available.
- Disable editing controls for partner admins.
- Enforce read-only access in the API, not just the UI.

### Platform admin experience

The platform admin experience should add a masjid management area to:

- Create and edit masjid records.
- Confirm location, coordinates, and timezone.
- Activate/deactivate a masjid.
- Create or reset partner admin accounts.
- Create, rotate, and revoke API credentials.
- Inspect the masjid's configuration and audit history.
- Manage centrally controlled Adhan and Hijri settings.

---

## 8. Adhan and Hijri calendar governance

The goal is to let partners understand the rules being applied without allowing them to alter centrally governed decisions.

### Adhan calculation rules

Recommended policy:

- Platform administrators own and edit the Adhan calculation configuration.
- Partner administrators can view the active configuration and its explanation.
- The system should make clear which settings are platform-managed.
- If different masjids need different Adhan configurations, platform admins can assign an approved configuration to each masjid. This is preferable to allowing partner admins to edit calculation rules directly.

### Hijri calendar and month-end decisions

Not all masjids necessarily follow the same moon-sighting authority or calendar policy. Decide whether all partner masjids follow your masjid's decisions or whether the platform can assign different centrally managed policies to different masjids.

Recommended policy:

- Platform administrators control month-end decisions and month-length adjustments.
- Partner admins can view the active Hijri month, month length/status, source or policy, and effective decision.
- The UI explains that these settings are read-only for partner admins.
- If needed, platform admins can configure different approved policies per masjid.

**Important implementation question:** The reviewed calendar override service appears to influence fallback Eid-date calculation, while the daily `hijri_date` is separately formatted using the astronomical calendar. Confirm whether a month-end adjustment is intended to shift all displayed Hijri dates. If yes, ensure the override is applied consistently throughout the date-generation path, not only to Eid fallback logic.

Relevant code references:

- [`calendar-override.service.ts`](https://github.com/abudayah/iqama-engine/blob/main/src/hijri-calendar/calendar-override.service.ts)
- [`schedule-builder.service.ts`](https://github.com/abudayah/iqama-engine/blob/main/src/schedule-builder/schedule-builder.service.ts)

---

## 9. Eid prayer configuration

The reviewed schedule builder currently supports two Eid prayer times in its generated schedule and has fallback values of 07:00 and 08:30 when no Eid configuration is found.

Recommended improvements for partner administration:

- Allow an appropriate number of Eid prayer entries rather than assuming two will always be sufficient.
- Allow custom labels (for example, “First prayer” or “Main musalla”).
- Support separate Eid al-Fitr and Eid al-Adha schedules.
- Make the date source/status visible (for example, centrally confirmed versus calculated/estimated).
- Show a clear warning when required Eid information is missing.
- Avoid silently presenting fallback times as though they were confirmed masjid decisions.
- Make it clear which values are partner-editable and which date decisions remain centrally governed.

The platform should decide whether partner admins can set the prayer times while the platform controls the date, or whether the platform controls both. The recommendation is to allow partner admins to manage their own Eid prayer times while keeping the calendar/month-end decision centrally managed.

**API compatibility note:** `DailySchedule` currently exposes fixed `eid_prayer_1` and `eid_prayer_2` fields matched by the labels `'1st Eid Prayer'` and `'2nd Eid Prayer'` in `ScheduleBuilderService`. Supporting an arbitrary number of Eid prayers and custom labels in the schedule response is a breaking schema change for existing display clients; either keep `eid_prayer_1`/`eid_prayer_2` alongside a new structured array or defer arbitrary Eid slots to v2.

Relevant code reference:

- [`schedule-builder.service.ts`](https://github.com/abudayah/iqama-engine/blob/main/src/schedule-builder/schedule-builder.service.ts)

---

## 10. Audit history and accountability

Once multiple organizations are using the platform, changes need to be attributable to an individual administrator rather than a shared password or generic `admin` identity.

Record at least:

- Masjid ID.
- Administrator/account ID.
- Action performed.
- Entity and record affected.
- Previous value and new value, where appropriate.
- Timestamp.
- Request/correlation ID where available.

Audit events should cover Iqama rule changes, overrides, Eid changes, credential creation/revocation, account activation/deactivation, and platform-admin changes to centrally governed settings.

The review found that `IqamaRuleVersion`, `AdhanConfigVersion`, and `AdhanConfigPeriod` already include a `createdBy` column, currently hardcoded to `"admin"` because administrators share a password. Individual accounts will allow both those existing `createdBy` fields and the new audit log to attribute changes accurately.

Relevant reference:

- [Iqama rules system documentation](https://github.com/abudayah/iqama-engine/blob/main/.kiro/steering/iqama-rules-system.md)

---

## 11. Initial configuration and defaults

A new masjid must be ready to use immediately after provisioning. The platform should create a valid initial configuration rather than leaving required settings empty.

On masjid creation, provision or assign:

- Default Iqama rule version.
- Initial Adhan configuration/policy assignment.
- Hijri calendar policy assignment.
- Empty or explicitly unconfigured Eid settings.
- Initial override state.
- Masjid-specific schedule/cache namespace.
- At least one partner admin account if partner admin access is being enabled.

The review noted that the rules engine can return an error when no valid stored Iqama rule set exists. Provisioning therefore needs to create or assign a valid initial rule set, not just create the `Masjid` row.

**Do not silently treat an unconfigured Eid schedule as confirmed.** Display a clear setup status and warning until the masjid or platform admin confirms the Eid details.

Relevant reference:

- [Iqama rules system documentation](https://github.com/abudayah/iqama-engine/blob/main/.kiro/steering/iqama-rules-system.md)

---

## 12. Database, backups, and operations

The current project uses SQLite with Prisma. SQLite may be sufficient for an initial, low-volume pilot, but plan for the operational requirements of multiple organizations and concurrent administration.

Recommendations:

- Evaluate managed PostgreSQL before production scale or significant concurrent writes.
- Maintain automated backups and periodically test restoration.
- Ensure individual masjid configuration can be exported and restored.
- Define retention and recovery procedures for audit records and credentials.
- Monitor API failures, authentication failures, and schedule-generation errors by masjid.
- Avoid logging passwords, raw API keys, session cookies, or other secrets.
- Make tenant ID available in structured logs and metrics without exposing sensitive information.

A database migration to PostgreSQL is not necessarily a prerequisite for a small pilot. Tenant isolation and safe credential handling are prerequisites regardless of database choice.

---

## 13. Recommended API and permission boundaries

The exact endpoint design should follow existing routing conventions, but the API should have clear separation between platform administration, partner administration, and partner integration access.

### Example endpoint groups

| Endpoint group (illustrative)                       | Intended caller           | Access boundary                                                    |
| --------------------------------------------------- | ------------------------- | ------------------------------------------------------------------ |
| `POST /api/v1/platform/masjids`                     | Platform super admin      | Create a masjid                                                    |
| `PATCH /api/v1/platform/masjids/:id`                | Platform super admin      | Update masjid profile/location/status                              |
| `POST /api/v1/platform/masjids/:id/api-credentials` | Platform super admin      | Issue or rotate credentials                                        |
| `GET /api/v1/admin/me`                              | Authenticated admin       | Return current account, role, and tenant context                   |
| `GET /api/v1/admin/iqama-rules`                     | Partner or platform admin | Own masjid for partner; selected/all masjids for platform admin    |
| `PUT /api/v1/admin/iqama-rules/base`                | Partner or platform admin | Append a new Iqama rule version for own masjid                     |
| `GET /api/v1/admin/adhan-config`                    | Partner or platform admin | Read applied configuration                                         |
| `PUT /api/v1/admin/adhan-config/base`               | Platform super admin      | Central configuration only                                         |
| `GET /api/v1/admin/governance/hijri-calendar`       | Partner or platform admin | Read applied calendar policy/status                                |
| `POST /api/v1/hijri-calendar/override`              | Platform super admin      | Month-end/calendar governance only (split from Eid writes)         |
| `GET /api/v1/admin/eid-prayers`                     | Partner or platform admin | Own masjid's Eid settings for partner                              |
| `PUT /api/v1/admin/eid-prayers`                     | Partner or platform admin | Own masjid's editable Eid details (new dedicated route)            |
| `GET /api/v1/masjids/:slug/schedule`                | Authorized API client     | Public/partner access policy to be defined; tenant-specific result |

These are proposed endpoint shapes, not a claim that they already exist.

### Permission enforcement rules

- Resolve the principal (admin account or API credential) before executing a protected operation.
- Derive tenant scope from that principal.
- Check both role permissions and resource ownership.
- Reject attempts to access another masjid's records.
- Apply the same authorization to list, detail, preview, export, history, and mutation endpoints.
- Keep API integration scopes distinct from browser admin permissions.

---

## 14. Security and tenant-isolation test requirements

Before onboarding external masjids, add automated tests proving that tenant data cannot leak across boundaries.

At minimum, test the following scenarios:

1. Masjid A can retrieve its own schedule and Masjid B cannot be selected by changing a request parameter.
2. Masjid A cannot read Masjid B's Iqama rules, overrides, Eid settings, or history.
3. Masjid A cannot update or delete Masjid B's records by guessing or supplying a record ID.
4. A partner admin cannot change Adhan configuration or Hijri month-end decisions through the API.
5. A partner admin cannot create, revoke, or rotate API credentials.
6. A revoked API key immediately stops authenticating.
7. An inactive masjid or deactivated admin account cannot use the portal/API as applicable.
8. Schedule cache keys and invalidation are isolated by masjid.
9. Schedule calculations use the correct masjid coordinates and timezone.
10. Partner access cannot invoke global cache clearing or platform-level masjid management.
11. Initial provisioning creates or assigns a valid Iqama rule set.
12. Audit entries identify the actual administrator and masjid for each change.

These tests should include direct HTTP/API tests, not only React component tests.

---

## 15. Proposed implementation phases

Avoid implementing every feature at once. The following sequence establishes tenant isolation first and then exposes the partner experience.

| Phase | Work                                                                        | Priority               |
| ----- | --------------------------------------------------------------------------- | ---------------------- |
| 1     | Add Masjid model and per-masjid location/timezone configuration             | Essential              |
| 2     | Introduce individual admin authentication and masjid-scoped API credentials | Essential              |
| 3     | Add tenant ownership and scoping to database models and service queries     | Essential              |
| 4     | Make schedule caching and invalidation tenant-specific                      | Essential              |
| 5     | Add role/permission guards and platform-versus-partner admin behavior       | Essential              |
| 6     | Adapt existing admin UI for partner Iqama and Eid management                | Essential              |
| 7     | Add read-only Adhan and Hijri governance views for partners                 | Essential              |
| 8     | Add audit history and credential lifecycle management                       | Important              |
| 9     | Add enhanced onboarding and partner self-service account management         | Later                  |
| 10    | Reassess database/hosting scaling and operational tooling                   | Before broader rollout |

### Suggested ownership boundaries

- **Engine work:** tenant context, schema/migrations, authentication, authorization, query scoping, schedule generation, caching, audit logging, API contract, and tests.
- **UI work:** login/session handling, role-aware navigation, partner-specific settings pages, read-only governance pages, platform masjid management, and clear configuration states.
- **Operations work:** secret provisioning, backups, monitoring, deployment configuration, and support procedures.

---

## 16. Acceptance criteria for the first partner release

The first partner release is ready when all of the following are true:

- A platform admin can create a masjid and set its name, coordinates, and timezone.
- A platform admin can create a partner admin account and issue a unique API credential.
- The partner can sign in to the existing admin portal.
- The partner can only access its own masjid's data.
- The partner can edit its own Iqama rules and permitted overrides.
- The partner can configure its own Eid prayer times/details within the agreed policy.
- The partner can view the applied Adhan rules and cannot change them.
- The partner can view the Hijri calendar/month-end status and cannot change centrally governed decisions.
- Prayer schedules use the correct location and timezone for each masjid.
- Schedule caches do not mix data between masjids.
- Platform-only functions, including global cache clearing and credential administration, are unavailable to partner admins at both UI and API levels.
- Changes are recorded in an audit history with the responsible administrator and masjid.
- Automated cross-tenant authorization tests pass.

---

## 17. Decisions to confirm before implementation

The architecture can proceed with the recommendations above, but the following product decisions should be explicitly settled:

1. **Hijri policy:** Do all masjids follow the platform's month-end decisions, or can the platform assign a different centrally managed policy to each masjid?
2. **Adhan configuration:** Is one Adhan configuration shared by every masjid, or can the platform assign different configurations to different masjids? Note that the current Adhan configuration includes Port Coquitlam-specific settings (e.g., `TwilightAngle`, May–July Isha `-6 min`), so sharing one config in v1 assumes all v1 partner masjids share the same geographic region and madhab.
3. **Eid ownership and response shape:** Can partner admins set Eid prayer times while the platform controls the date, as recommended? And should v1 preserve `eid_prayer_1`/`eid_prayer_2` on `DailySchedule` for backward compatibility?
4. **API access and legacy public routes:** Which schedule and read endpoints should partner API keys access? Should schedule retrieval be available without a key, or always require a credential? Specifically, confirm how existing unauthenticated routes (`GET /api/v1/schedule`, `GET /api/v1/hijri-calendar/*`) polled by Masjid al-Hidayah's current displays will remain backward-compatible.
5. **Admin accounts:** Will each masjid initially have one admin account, or should the data model support multiple admins per masjid from day one?
6. **Credential policy:** Should partner admins be required to change their initial password on first login, and what is the password-reset process?
7. **Database:** Is SQLite acceptable for the initial pilot, with PostgreSQL planned before broader adoption, or should the migration happen as part of this project?

These decisions do not change the core recommendation: tenant isolation must be implemented throughout the API, data layer, and cache before external masjids are onboarded.

---

## 18. Final recommendation

Keep the first release deliberately simple:

1. Manually register each partner masjid.
2. Enter or confirm its location, coordinates, and timezone.
3. Generate a unique masjid ID, partner admin account, and API credential.
4. Give the partner access to the existing admin portal only.
5. Allow the partner to customize its own Iqama and Eid settings.
6. Give the partner read-only visibility into Adhan rules and Hijri calendar decisions.
7. Keep platform administration, centrally governed rules, credentials, and global operations under your control.

**Make the system multi-tenant at the database and API level from the beginning, even if onboarding remains manual.** This is the most important architectural decision. Adding tenant boundaries later would require substantial changes to data models, service queries, schedule generation, caching, and authorization.


## 19. Phase 2 implementation status (PR #19)

The initial multi-tenant schema/migration, human admin sessions, machine API credentials, platform provisioning, tenant-aware schedule generation/cache, and tenant-scoped partner admin endpoints have been added. Adhan calculation and Hijri month-end settings remain centrally governed. Existing public schedule/Hijri routes continue to use the first tenant for compatibility.

Known remaining work before partner pilot: complete the two-tenant integration matrix for ID-based reads/writes/previews, finish account reset/deactivation and API credential list/rotation management, audit legacy platform configuration writes, review all timezone-sensitive Hijri helpers, and complete full CI verification. Do not treat this PR as production-pilot approval until every P0 test passes.
