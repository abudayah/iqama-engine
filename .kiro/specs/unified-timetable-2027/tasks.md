# Implementation Plan: Unified 2027 Timetable & Multi-Masjid Partner Platform

## Overview

Support the Greater Vancouver 2027 unified prayer timetable across multiple partner masjids:

- Each masjid has its own coordinates and timezone, so Azan times are calculated per masjid using the shared Greater Vancouver rules.
- Super admins control platform-wide Azan calculation rules and provision partner masjids (creating partner admin username + password and per-masjid API keys).
- Partner admins log in to manage their own masjid's settings, and use their masjid's API key to power custom apps/displays.

## Key Decisions

| Area                         | Decision                                                                                                                                                                                                                                |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Coordinates & timezone**   | Per masjid (each masjid stores its own latitude, longitude, and IANA timezone). Port Coquitlam is migrated as the first masjid, not a global constant.                                                                                  |
| **Azan calculation rules**   | Centrally governed by **super admin** (`AdhanConfigVersion` / `AdhanConfigPeriod`, including `15°/15°`, `MiddleOfTheNight`, `Dhuhr +2`, `Maghrib +1`, `Fajr notBefore 03:15`, `Isha notAfter 23:00`). **Read-only** for partner admins. |
| **Asr times**                | Compute and expose both majority (Shafi'i) Asr (`asr.azan`) and Hanafi Asr (`asr_hanafi`) on `DailySchedule`.                                                                                                                           |
| **Super admin provisioning** | Super admin creates each partner masjid, creates partner admin accounts (`username` + `password`), and generates/revokes per-masjid API keys (shown once).                                                                              |
| **Partner admin settings**   | Partner admin logs in (username + password) to manage **only their own masjid**: location (coordinates), Iqama rules & overrides, Hijri moon sighting / end-of-month override, Eid prayer times, and Qiyam time.                        |
| **Partner API keys**         | Scoped to one masjid so partner masjids can build custom apps/displays against the schedule API (read-only by default; cannot mutate platform or other masjids' data).                                                                  |

---

## Phase 1 — Greater Vancouver 2027 Unified Timetable (Azan Rules + Hanafi Asr)

- [x] 1. Extend `AdhanConfig` with per-prayer time bounds (`notBefore` / `notAfter`)
  - [x] 1.1 Add optional `notBefore?: string | null` and `notAfter?: string | null` (`HH:mm`) to `PrayerSettings` and optional resolved `notBefore?: string | null` / `notAfter?: string | null` to `ResolvedPrayerParams` in `src/adhan-config/adhan-config.types.ts`
  - [x] 1.2 Update `src/adhan-config/dto/` (`create-version.dto.ts`, `create-period.dto.ts`, `update-period.dto.ts`, `preview.dto.ts`) so `notBefore` and `notAfter` pass `ValidationPipe` (`whitelist: true`)
  - [x] 1.3 Update `src/adhan-config/adhan-config.validator.ts`:
    - Validate `HH:mm` 24-hour format (`00:00`–`23:59`) when set
    - Reject `notBefore > notAfter` when both are set on the same prayer
    - Run the year-sweep sanity check with bounds applied so prayer order (`fajr < sunrise < dhuhr < asr < maghrib < isha`) holds on all 365 days
  - [x] 1.4 Update `src/adhan-config/adhan-config.resolver.ts` to merge `notBefore` / `notAfter` from base version + active periods (supporting explicit `null` in a period to clear a base bound)

- [x] 2. Apply Azan bounds and compute Hanafi Asr in `AdhanAdapter`
  - [x] 2.1 Add `asrHanafi: Dayjs` to `RawPrayerTimes` in `src/adhan/adhan.adapter.ts`
  - [x] 2.2 Accept masjid coordinates and timezone as parameters (instead of relying only on global env vars) so each masjid calculates Azan for its own location
  - [x] 2.3 In `getPrayerTimesFromConfig`, clamp each prayer's computed time against `notBefore` (floor) and `notAfter` (cap) in the masjid's timezone using `src/rules/time-utils.ts` (never `.hour()` / `.minute()` setters on tz-aware `Dayjs`)
  - [x] 2.4 Compute `asrHanafi` using `Madhab.Hanafi` with the resolved `asr` parameters

- [x] 3. Expose `asr_hanafi` and clamped flag in `ScheduleBuilderService`
  - [x] 3.1 Add `asr_hanafi: string` (`HH:mm`) to `DailySchedule` in `src/schedule/daily-schedule.interface.ts`
  - [x] 3.2 Populate `asr_hanafi` in `src/schedule-builder/schedule-builder.service.ts`
  - [x] 3.3 Set `azan_customized: true` on a `PrayerEntry` when its Azan time was either offset (`offsetMinutes !== 0`) or clamped by `notBefore` / `notAfter`
  - [x] 3.4 Verify `buildWeeklyContext` / `getWeeklyCtx` uses the config-resolved (and clamped) Azan times for Fajr and Isha weekly windows

- [x] 4. Seed the 2027 Unified Greater Vancouver Azan config
  - [x] 4.1 Update `prisma/seed-adhan-config.ts` to idempotently create an `AdhanConfigVersion` with `effectiveFrom: '2027-01-01'` (even when an older `1970-01-01` version already exists):
    - `general`: `method: 'NorthAmerica'`, `madhab: 'shafi'`, `highLatitudeRule: 'MiddleOfTheNight'`, `polarCircleResolution: 'Unresolved'`, `rounding: 'Nearest'`
    - `prayers`: `fajr: { notBefore: '03:15' }`, `dhuhr: { offsetMinutes: 2 }`, `maghrib: { offsetMinutes: 1 }`, `isha: { notAfter: '23:00' }`
  - [x] 4.2 Stop seeding the legacy `Summer Isha Adjustment` (`-6 min` May–Jul) period for years `>= 2027` while leaving `2026` untouched

---

## Phase 2 — Multi-Masjid Data Models, Auth, Provisioning & Partner APIs

_(Builds on `docs/multi-masjid-backend-tasks.md` `MMB-01`–`MMB-16`, updated to make Hijri moon-sighting / end-of-month and masjid location partner-manageable.)_

- [ ] 5. Masjid, admin user, and API key data models (Prisma + migration)
  - [x] 5.1 Add `Masjid` model (`id`, `slug`, `name`, `address?`, `latitude`, `longitude`, `timezone`, `isActive`, timestamps)
  - [x] 5.2 Add `AdminUser` model (`id`, `username` unique, `passwordHash`, `role: SUPER_ADMIN | MASJID_ADMIN`, `masjidId?` required for `MASJID_ADMIN`, `isActive`, timestamps)
  - [x] 5.3 Add `MasjidApiKey` model (`id`, `masjidId`, `label`, `keyPrefix`, `keyHash`, `scopes`, `isActive`, `lastUsedAt?`, `revokedAt?`, timestamps) — store only hashed keys, never plaintext
  - [x] 5.4 Add `masjidId` foreign key + tenant-scoped unique constraints/indexes to masjid-owned models:
    - `IqamaRuleVersion`
    - `Override`
    - `SpecialPrayer` (`[masjidId, hijri_year, type]`)
    - `QiyamConfig` (`[masjidId, hijri_year]`)
    - `CalendarOverride` (per-masjid Hijri moon-sighting / end-of-month override)
  - [x] 5.5 Write additive migration + data migration creating Masjid al-Hidayah (Port Coquitlam) as the initial masjid and linking all existing records to it

- [ ] 6. Authentication: Super Admin & Partner Admin login + Per-Masjid API Keys
  - [x] 6.1 Implement login endpoints (`/api/v1/auth/login`, `/api/v1/auth/logout`, `/api/v1/auth/me`) using `username` + `password` (bcrypt/argon2 hashed) with session/JWT auth and strict login rate limiting
  - [x] 6.2 Implement per-masjid API key authentication (`x-api-key`) resolving `masjidId` and key scopes for public/partner app API calls (schedule, hijri status, eid prayers, qiyam config)
  - [ ] 6.3 Keep `AdhanConfigVersion` and `AdhanConfigPeriod` platform-owned (super-admin write, partner read-only)

- [ ] 7. Super Admin Provisioning & Credential Management APIs (`/api/v1/super-admin/...`)
  - [x] 7.1 `POST/GET/PATCH /api/v1/super-admin/masjids` — create, list, update, activate/deactivate partner masjids (validating coordinates + IANA timezone and seeding default Iqama rules)
  - [ ] 7.2 `POST/GET/PATCH /api/v1/super-admin/masjids/:id/admins` — create partner admin accounts (`username` + `password`), reset passwords, activate/deactivate accounts
  - [ ] 7.3 `POST/GET/DELETE /api/v1/super-admin/masjids/:id/api-keys` — generate new API key for a masjid (returned in plaintext **once** at creation), list key prefixes/labels/last-used, and revoke keys

- [ ] 8. Role & Permission Guards + Tenant-Scoped Partner Admin APIs
  - [x] 8.1 Enforce role guards (`SUPER_ADMIN` vs `MASJID_ADMIN`) and derive `masjidId` strictly from the authenticated user/API key (never trust client-supplied `masjidId`)
  - [ ] 8.2 Partner admin (`MASJID_ADMIN`) can manage **their own masjid**:
    - Masjid location (`PATCH /api/v1/admin/masjid` — latitude, longitude, timezone with validation + cache invalidation)
    - Iqama rules (`/api/v1/admin/iqama-rules`)
    - Prayer overrides (`/api/v1/admin/overrides`)
    - Hijri moon sighting / end-of-month (`/api/v1/hijri-calendar/override`)
    - Eid prayer times & Qiyam time (`/api/v1/hijri-calendar/...`)
  - [x] 8.3 Partner admin has **read-only** access to active Adhan calculation rules (`GET /api/v1/admin/adhan-config`); any write returns `403`
  - [x] 8.4 Make `ScheduleBuilderService` and its in-memory cache tenant-aware (`schedule:<masjidId>:YYYY-MM`), including in-flight deduplication and tenant-scoped cache invalidation

---

## Phase 3 — Tests, Snapshot Verification, Docs & PR

- [ ] 9. Tests and snapshot verification
  - [x] 9.1 Unit tests for `notBefore`/`notAfter` validator, resolver, `AdhanAdapter` clamping, `asrHanafi`, and `TZ=UTC` timezone safety
  - [x] 9.2 Concrete 2027 date tests (Jan 1, May 21, Jun 15, Jul 18, Dec 21) cross-checked against the Greater Vancouver 2027 timetable
  - [ ] 9.3 Tenant-isolation, auth, and RBAC tests: super admin provisioning (masjid + user + API key), partner login, partner cannot edit Adhan rules (`403`), partner cannot read/write another masjid's data, API key resolves only its own masjid's schedule
  - [x] 9.4 Run `src/iqama-rules/iqama-rules.snapshot.spec.ts`, review any 2027 summer Iqama diffs, and update `src/iqama-rules/fixtures/iqama-snapshot.json` only after review

- [ ] 10. Documentation, checks, and PRs
  - [x] 10.1 Sync updated ownership decisions (per-masjid Hijri override & location) into `docs/multi-masjid-backend-tasks.md` and `docs/multi-masjid-findings-and-recommendations.md`
  - [x] 10.2 Update `.kiro/steering/` docs and `README.md`
  - [x] 10.3 Run `npm run lint`, `npm run test:cov`, and `npm run build`
  - [x] 10.4 Ship in focused PRs on feature branches into `main` (recommended: PR 1 = Phase 1 2027 timetable, PR 2 = Phase 2 multi-masjid auth/provisioning/tenancy)


> PR #19 implements the tenant data foundation, auth/session flow, partner API-key schedule access, provisioning, partner admin routes and tenant cache. Task 9.3 remains a P0 release gate; do not onboard external masjids until the complete cross-tenant integration matrix passes.
