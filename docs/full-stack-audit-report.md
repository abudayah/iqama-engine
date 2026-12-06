# Full-Stack Audit Report: `iqama-engine` & `iqama-ui`

**Date:** 2026-12-06
**Repositories Reviewed:** `iqama-engine` (NestJS 12 / Prisma 7 / SQLite / `adhan` / `dayjs-hijri`) & `iqama-ui` (React 19 / Vite 8 / Tailwind 4 / i18next / PWA)
**Perspectives:** Senior Software Engineer, Front-End Engineer, UX Designer, Security Engineer, and Masjid Imam / Islamic Domain Specialist

---

## Executive Summary

Both repositories have strong engineering foundations: modular NestJS architecture, property-based tests (`fast-check`) alongside Vitest unit/e2e suites, Sharp-based raster-only logo sanitization, strict server-side tenant binding on partner admin controllers, parameterized Prisma `$queryRaw` queries, and clean CSS hex validation.

However, deep code review surfaced **critical correctness, security, UX, and Fiqh/domain defects** — concentrated around Hijri moon-sighting wiring, timezone/DST/midnight rollover handling, partner API key exposure, tenant lifecycle enforcement, multi-masjid Islamic diversity, and Arabic/RTL completeness.

### Severity Overview

| Severity     | `iqama-engine` | `iqama-ui` | Cross-Repo / Domain |
| ------------ | :------------: | :--------: | :-----------------: |
| **Critical** |       5        |     4      |          5          |
| **High**     |       7        |     11     |          5          |
| **Medium**   |       9        |     9      |          3          |
| **Low**      |       3        |     2      |          —          |

---

## 1. Critical Bugs (Ship-Blockers)

### 1.1 Night-of-29th-Ramadan Moon Sighting Silently Drops the Calendar Override

- **Repos & Locations:**
  - `iqama-ui/src/pages/RamadanEidPage.tsx:180-190, 220-227`
  - `iqama-engine/src/schedule-builder/schedule-builder.service.ts:51-68, 353-363`
  - `iqama-ui/src/hooks/usePrayerContext.ts:54-62, 156-160`
- **Root Cause:**
  1. In `RamadanEidPage.tsx`, confirming moon sighting during Ramadan (month 9) or Dhul Qi'dah (month 11) opens `EidPrayerModal` expecting it to dispatch the override POST. However, `handleModalSubmit` only calls `saveEidPrayers()` + `refetch()` — it **never calls `submitOverride(payload)` or `refetchStatus()`**.
  2. In `ScheduleBuilderService.buildMonth()`, `prisma.calendarOverride` is **never queried**. `formatHijriDate()`, `isAstronomicalEidDay()`, and `isQiyamNight()` rely solely on astronomical `dayjs-hijri`.
  3. In `usePrayerContext.ts`, `getHijriDate(getNow())` recomputes the Hijri date client-side in browser-local time, ignoring `todaySchedule.hijri_date`.
- **Impact:** Confirming a 29-day Ramadan saves Eid times but never shifts the Hijri calendar. Even when a `CalendarOverride` exists in DB, `isAstronomicalEidDay(actualEidDate)` returns `false`, **omitting `eid_prayer_1`/`eid_prayer_2` on actual Eid day** while still injecting `qiyam_time` on Eid eve.
- **Fix:**
  - In `RamadanEidPage.tsx`, dispatch `submitOverride(payload)` (and `refetchStatus()`) when `handleModalSubmit` is triggered from a sighting confirmation.
  - In `ScheduleBuilderService.buildMonth()`, load active `CalendarOverride` records to compute effective Hijri dates, and inject `SpecialPrayer` entries directly by their stored `date`.
  - Include numeric `hijri_day` and `hijri_month` on `DailySchedule` and consume them in `usePrayerContext.ts`.

### 1.2 `isDstActive()` Hits the `dayjs-hijri` `.set()` Trap & Inverts Southern Hemisphere

- **Location:** `iqama-engine/src/schedule-builder/is-dst.ts:8-12`
- **Root Cause:** `const jan1 = d.startOf('year');` internally calls `.set()`, which `dayjs-hijri` overrides and strips `$x.$timezone` from, silently reverting `jan1` to `TZ=UTC` (offset `0`).
- **Impact:** Under `TZ=UTC`, `d.utcOffset() > 0` is **always `false`** for `America/Vancouver` (`-420`/`-480`) and **always `true`** for `Asia/Riyadh` (`+180`). Even with `dayjs.tz(`${year}-01-01`, tz)`, Southern Hemisphere zones (`Australia/Sydney`, `Pacific/Auckland`) observe DST on Jan 1, inverting the check.
- **Fix:**
  ```ts
  const y = date.slice(0, 4);
  const stdOffset = Math.min(
    dayjs.tz(`${y}-01-01T12:00:00`, tz).utcOffset(),
    dayjs.tz(`${y}-07-01T12:00:00`, tz).utcOffset(),
  );
  return d.utcOffset() > stdOffset;
  ```

### 1.3 Frontend `parseMasjidTime` DST Iteration Bug & Hardcoded `'UTC'` Fallback

- **Location:** `iqama-ui/src/logic/masjid-time.ts:16, 38-73` (specifically line 72)
- **Root Cause:**
  - Line 72 assigns `candidate = naiveUtcMs + diff;` instead of `candidate += diff;`. When a DST boundary lies between `naiveUtcMs` and the first iteration's `candidate`, iteration 2 adds only the residual error to `naiveUtcMs`, discarding the entire UTC offset and oscillating 1–2 hours off.
  - Line 16 defaults `MASJID_TIMEZONE` to `'UTC'` if `VITE_MASJID_TIMEZONE` is unset, and does not accept per-masjid timezones at runtime.
- **Fix:** Change line 72 to `candidate += diff;`. Pass the masjid's IANA timezone from API metadata into `parseMasjidTime(date, time, timeZone)`.

### 1.4 Midnight Rollover Stops on `DONE_STATE` & Browser-Local Time Leaks

- **Locations:**
  - `iqama-ui/src/hooks/usePrayerContext.ts:130-148`
  - `iqama-ui/src/hooks/useSimulator.ts:39-58, 62-71`
  - `iqama-ui/src/components/HeroBanner.tsx:58-61, 503-506`
- **Root Cause:**
  1. When `nextPrayer === null` or `nextSchedule === null` (`DONE_STATE`), `usePrayerContext` returns early without starting `setInterval` — unattended masjid TVs/displays never roll over at midnight until manually reloaded.
  2. `todayLocalStr()` and `simNow` in `useSimulator.ts`, plus `nowMinutes()` and peek countdowns in `HeroBanner.tsx`, use browser-local `Date` methods instead of `MASJID_TIMEZONE`. Viewers in another timezone fetch the wrong day around their local midnight and see wrong sky/countdown states.
- **Fix:** Derive `todayStr` and `nowMinutes` in the masjid's IANA timezone via `Intl.DateTimeFormat`, construct `simNow` and peek targets via `parseMasjidTime`, and run a dedicated midnight-rollover timer independent of `DONE_STATE`.

### 1.5 `VITE_PARTNER_API_KEY` Exposed in Public Client JS Bundle

- **Location:** `iqama-ui/src/services/schedule-service.ts:4-19`
- **Root Cause:** `import.meta.env['VITE_PARTNER_API_KEY']` is statically inlined into the built frontend bundle and transmitted in `x-api-key` headers.
- **Impact:** Any user inspecting DevTools or the JS bundle extracts the partner API credential.
- **Fix:** Remove `VITE_PARTNER_API_KEY` from frontend builds; serve public partner schedules via a public tenant-slug route (e.g., `GET /api/v1/masjids/:slug/schedule`) or a backend-for-frontend proxy.

### 1.6 Backend UTC Leaks & Day-Overflow in Hijri Calendar Endpoints

- **Locations:**
  - `iqama-engine/src/hijri-calendar/calendar-override.service.ts:40-59`
  - `iqama-engine/src/hijri-calendar/hijri-calendar.controller.ts:84, 110, 124, 136`
- **Root Cause:**
  - `hijriToGregorian()` calls `.set('year', ...).set('month', ...).set('date', hijriDay)`. When today is the 30th of a Hijri month, setting a 29-day month before setting `date` to `1` overflows into the next Hijri month, shifting Eid fallback dates by a full month.
  - `HijriCalendarController` calls bare `dayjs()` (UTC under `TZ=UTC`) in `deleteOverride`, `getEidPrayers`, `getQiyamConfig`, and `saveQiyamConfig`. After 17:00 Pacific (00:00 UTC), these endpoints target the next day/month/Hijri year.
- **Fix:** Always `.set('date', 1)` before `.set('year', ...)` and `.set('month', ...)`; resolve and apply `.tz(masjidTz)` in `HijriCalendarController`.

### 1.7 Cross-Month `SpecialPrayer` Query Drops Eid Times

- **Location:** `iqama-engine/src/schedule-builder/schedule-builder.service.ts:219-255`
- **Root Cause:** `specialPrayer.findMany` filters strictly within `[monthStart, monthEnd]`. When Eid Day 1 falls on the last day of a Gregorian month (e.g., `YYYY-03-31`), building the next month misses the record and falls back to `07:00`/`08:30`. (Also see Domain §6.3: Eid prayers should only be published on Day 1.)

### 1.8 Adhan Config Editor UI/API Contract Is Broken End-to-End (Cross-Repo)

- **Repos & Locations:**
  - `iqama-ui/src/services/adhan-config-service.ts:19-120`
  - `iqama-engine/src/platform/partner-admin.controller.ts:495-498`
- **Root Cause:**
  1. `adhan-config-service.ts` calls `POST /api/v1/partner/admin/adhan-config/preview`, `PUT .../base`, `POST/PATCH/DELETE .../periods`, and `GET /api/v1/partner/admin/schedule` — **none of these routes exist** on `PartnerAdminController` (which only exposes `GET adhan-config`). The full write routes still live on the legacy `ApiKeyGuard`-protected `/api/v1/admin/adhan-config`.
  2. `fetchAdhanCatalog()` (`adhan-config-service.ts:27-37`) returns a hardcoded empty catalog (`methods: [], madhabValues: []`), leaving the editor without server-defined options.
- **Impact:** Session-authenticated platform admins cannot preview or save Adhan configuration changes from the UI.
- **Fix:** Expose session-authenticated routes for Adhan catalog, preview, base version, periods, and schedule preview guarded by `platform:governance:write` (or tenant-scoped when AdhanConfig becomes per-masjid), and add a CI route-contract check.

### 1.9 Hijri Month-Length Override Still Calls Legacy `ApiKeyGuard` Endpoint (Cross-Repo)

- **Repos & Locations:**
  - `iqama-ui/src/services/hijri-calendar-service.ts:7-28`
  - `iqama-engine/src/hijri-calendar/hijri-calendar.controller.ts`
  - `iqama-engine/src/platform/partner-admin.controller.ts`
- **Root Cause:** `submitOverride()` and `deleteOverride()` call `/api/v1/hijri-calendar/override` with `requiresAuth: true`, which is protected by legacy `ApiKeyGuard` (`ADMIN_PASSWORD` in `x-api-key`) rather than `AdminSessionGuard`. Meanwhile, `fetchHijriStatus()` falls back to the primary masjid's public `/api/v1/hijri-calendar/status` (or build-time `VITE_PARTNER_API_KEY`) instead of the active admin session's tenant.
- **Impact:** Admins logged in via the new session-cookie flow cannot submit or revert moon-sighting month-length decisions.
- **Fix:** Add session-authenticated Hijri governance endpoints aligned with the chosen ownership model (platform-wide vs. per-masjid) and migrate `hijri-calendar-service.ts` off `ApiKeyGuard` and `iqama_ui_api_key`.

---

## 2. Security Audit

### `iqama-engine`

| Severity   | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                           | Location                                                                                                                   | Recommended Fix                                                                                                                                                                                   |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **HIGH**   | **`PartnerApiKeyGuard` bypasses `masjid.status === 'ACTIVE'`:** Only checks `!credential.masjid.isActive`, omitting `status !== 'ACTIVE'`. Keys issued for `PENDING_APPROVAL` masjids (or masjids moved back to `PENDING_APPROVAL` via `PlatformService.update`) remain active on partner routes.                                                                                                                                                 | `src/auth/partner-api-key.guard.ts:29-36`                                                                                  | Add `\|\| credential.masjid.status !== 'ACTIVE'` or delegate to `AuthService.authenticateApiKey`.                                                                                                 |
| **HIGH**   | **Auto-linking Google OAuth by email (account takeover risk):** Unknown Google `sub` auto-links to any `AdminAccount` with matching `claims.email` — including `PLATFORM_ADMIN` — without verified prior email ownership, even when `ALLOW_GOOGLE_SIGNUP !== 'true'`. `AuthIdentity` also lacks `@@unique([adminAccountId, provider])`, allowing multiple Google `sub`s per account, and writes `AuthIdentity` before checking masjid suspension. | `src/auth/google-auth.service.ts:135-163`, `prisma/schema.prisma:150-162`                                                  | Require explicit opt-in or password re-auth before linking (never auto-link `PLATFORM_ADMIN`); add `@@unique([adminAccountId, provider])`; check masjid suspension before writing `AuthIdentity`. |
| **MEDIUM** | **Onboarding `@Throttle` completely bypassed:** `OnboardingController` sets `@Throttle({ default: { limit: 3, ttl: 300_000 } })`, but `throttle.config.ts` skips `default` on all `AdminSessionGuard` routes, falling back to `admin` (120 req/min).                                                                                                                                                                                              | `src/onboarding/onboarding.controller.ts:27-32`, `src/throttle/throttle.config.ts:26-54`                                   | Override the `admin` throttler bucket (`@Throttle({ admin: { limit: 3, ttl: 300_000 } })`) or add a dedicated throttler not skipped by `isAdminRoute`.                                            |
| **MEDIUM** | **TOCTOU race in `OnboardingController.createMasjid`:** `PENDING_USER` check runs outside `$transaction`; concurrent requests create multiple orphaned `Masjid` rows per user.                                                                                                                                                                                                                                                                    | `src/onboarding/onboarding.controller.ts:37-86`                                                                            | Inside `$transaction`, guard with `tx.adminAccount.updateMany({ where: { id, role: 'PENDING_USER', masjidId: null }, ... })` and throw `ConflictException` if `count !== 1`.                      |
| **MEDIUM** | **Google JWKS cache-busting DoS & missing timeout:** Any unauthenticated JWT with a random `kid` clears global `cachedKeys` and triggers an outbound `fetch()` with no `AbortSignal.timeout`. Uncaught `createPublicKey`/`verifySignature` errors can throw 500.                                                                                                                                                                                  | `src/auth/google-auth.service.ts:48-100`                                                                                   | Enforce a 60s minimum cooldown between refreshes, deduplicate in-flight fetches, add `AbortSignal.timeout(5000)`, and wrap signature verification in `try/catch` → `UnauthorizedException`.       |
| **MEDIUM** | **Event-loop DoS via synchronous `scryptSync` + unbounded password length:** Every login blocks the Node event loop; password DTOs lack `@MaxLength`.                                                                                                                                                                                                                                                                                             | `src/auth/auth.crypto.ts:6-28`, `src/auth/auth.controller.ts:26-28`                                                        | Switch to promisified async `crypto.scrypt` and add `@MaxLength(128)` to all password DTOs.                                                                                                       |
| **LOW**    | **Session & cookie hygiene gaps:** No session/CSRF rotation after onboarding upgrades `PENDING_USER` → `MASJID_OWNER`; expired `AdminSession` rows are never pruned; CSRF hash uses `!==` instead of `timingSafeEqual`; logout `Set-Cookie` omits `; Secure` in production.                                                                                                                                                                       | `src/onboarding/onboarding.controller.ts:70-73`, `src/auth/admin-session.guard.ts:29`, `src/auth/auth.controller.ts:86-90` | Rotate session/CSRF on privilege elevation; prune expired sessions; use `timingSafeEqual` for CSRF; include `${secure}` on logout cookies.                                                        |
| **LOW**    | **Logo upload & serving edge cases:** `upload()` runs Sharp + disk write before checking masjid existence and maps storage I/O errors to 400; `publicLogo()` leaves `Pragma: no-cache` from global middleware.                                                                                                                                                                                                                                    | `src/platform/masjid-logo.controller.ts:72-89, 179-183`                                                                    | Verify masjid exists before `logos.save()`; distinguish validation vs I/O errors; call `response.removeHeader('Pragma')` on `publicLogo()`.                                                       |
| **LOW**    | **Non-atomic audit logs & override overlap TOCTOU; hardcoded `ObserveModule` placeholders:** Audit logs and `assertNoOverlap` + `override.create/update` run outside transactions; `ObserveModule` falls back to `'YOUR_APP_KEY'`/`'YOUR_APP_SECRET'`.                                                                                                                                                                                            | `src/platform/partner-admin.controller.ts`, `src/platform/platform.service.ts`, `src/app.module.ts:44-48`                  | Wrap mutations + overlap checks + audit logs in `$transaction`; conditionally load `ObserveModule` only when env vars are configured.                                                             |

### `iqama-ui`

| Severity     | Finding                                                                                                                                                                                                                                                                                                                                                            | Location                                                                 | Recommended Fix                                                                                                                                                                                                                                                   |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **CRITICAL** | **Partner API key inlined in client bundle** (see §1.5).                                                                                                                                                                                                                                                                                                           | `src/services/schedule-service.ts:4-19`                                  | Replace with public slug route or BFF proxy.                                                                                                                                                                                                                      |
| **HIGH**     | **Missing HTTP security headers & weak `<meta>` CSP:** `public/.htaccess` sets zero security headers, leaks internal cPanel paths (lines 4–5), and sets `SetEnv TZ America/Vancouver` (line 7). `vite.config.ts:37` sets `script-src 'self' 'unsafe-inline'` in `<meta>` CSP, which also cannot enforce `frame-ancestors` (leaving `/admin` open to clickjacking). | `public/.htaccess:1-23`, `vite.config.ts:11-65`                          | Serve CSP, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `HSTS` as HTTP headers; remove `'unsafe-inline'` from `script-src`; add `object-src 'none'; base-uri 'self'`; set `frame-ancestors 'none'` on `/admin` and permit framing only on `/widget`. |
| **HIGH**     | **Plaintext `apiKey` in `localStorage` & unvalidated `baseUrl` protocol:** Legacy `iqama_ui_api_key` remains stored in `localStorage`; `ConfigGate` checks `new URL(baseUrl)` without restricting to `http:`/`https:`.                                                                                                                                             | `src/store/config-store.ts:24-62`, `src/components/ConfigGate.tsx:13-16` | Remove legacy `apiKey` persistence now that `HttpOnly` session cookies exist; lock `baseUrl` to `VITE_API_BASE_URL` in production builds.                                                                                                                         |
| **MEDIUM**   | **Unchecked `new URL(rawLogoUrl, ...)` can throw during render.**                                                                                                                                                                                                                                                                                                  | `src/pages/AdminPage.tsx:213-218`                                        | Wrap in `try/catch` and restrict to `https:`/`http:`.                                                                                                                                                                                                             |

### Verified Safe Controls

- **SQL Injection:** `OverrideService` and `HealthController` use parameterized Prisma `$queryRaw` tagged templates.
- **Cross-Tenant IDOR:** `PartnerAdminController`, `PartnerStaffController`, `PartnerCredentialsController`, and `MasjidLogoController` ignore `x-masjid-id` for non-`PLATFORM_ADMIN` roles and bind strictly to `req.principal.masjidId`.
- **RBAC Role Escalation:** Staff/platform endpoints restrict assignable roles to `['MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR']`; `PermissionsGuard` runs after `AdminSessionGuard`.
- **Logo Storage & Path Traversal:** `MasjidLogoService` decodes/re-encodes via Sharp (`limitInputPixels: 20_000_000`, raster-only → WebP, `X-Content-Type-Options: nosniff`, `safePath()`); public logo route enforces `isActive && status === 'ACTIVE'`.
- **CSS Injection:** `masjid-theme.ts` strictly validates `/^#[0-9a-fA-F]{6}$/`.

---

## 3. Backend Correctness & Performance (`iqama-engine`)

### Correctness Bugs

- **[HIGH] Post-midnight Isha produces `"24:00"` / `"24:05"` & breaks `weeklyLock`:** `toHHmm()` (`src/rules/iqama-guardrail.ts:15-16`) does not wrap `% 1440`. For high-latitude masajid where summer Isha is `00:15`, `toMin("00:15") = 15`, causing `Math.max(1435, 15)` in `iqama-rules.evaluator.ts:132` to pick `23:55` (before Azan). `AdhanAdapter.clampTime()` (`src/adhan/adhan.adapter.ts:359-372`) also anchors `"00:30"` to start-of-day instead of next day. Represent post-midnight Isha as `1440 + m` throughout evaluation and wrap `% 1440` on output.
- **[HIGH] Legacy `AdhanAdapter.getPrayerTimes()` uses process-TZ `date.getMonth()`:** `src/adhan/adhan.adapter.ts:216` miscomputes the month for UTC+13 zones (e.g., `Pacific/Auckland`). Use `dayjs(date).tz(location.timezone).month() + 1`.
- **[HIGH] `AdhanConfigService` validates year-sweep only at primary masjid coordinates & has period concurrency gap:** `src/adhan-config/adhan-config.service.ts:98-119, 353-459` only validates against `app.masjidLatitude`/`app.masjidLongitude`, does not re-validate on save, and `currentRevision` ignores concurrent `adhanConfigPeriod` edits.
- **[MEDIUM] Silent fallback to Vancouver legacy ISNA:** `src/schedule-builder/schedule-builder.service.ts:467-475` swallows errors in an empty `catch {}` without logging.
- **[MEDIUM] Sub-minute seconds mismatch between `OverrideService` (`OFFSET`) and `IqamaRulesEvaluator`:** `OverrideService` (`src/override/override.service.ts:148-161`) keeps raw Azan seconds before `ceilingToNearest5()`, whereas `toDayCtx()` truncates seconds, so an `OFFSET +10` override can land 5 minutes later than an `OFFSET +10` rule.

### Performance Bottlenecks

- **[HIGH] `IqamaRulesService.preview()` runs 26 sequential `buildMonth()` calls (~156 DB queries, ~1,716 Azan calcs):** `src/iqama-rules/iqama-rules.service.ts:328-339` recomputes identical DB metadata and raw Azan times twice across 13 months. Load DB inputs once, compute raw Azan times once per unique day (~372 days), and evaluate `current` and `proposed` rules in memory (~10–15× speedup).
- **[HIGH] 2× redundant Azan calculations & repeated `JSON.parse()` in `buildMonth()`:** `src/schedule-builder/schedule-builder.service.ts:280-318` calls `resolveRawTimes(date)` in both the day loop and `buildWeeklyContext()` (~66 calls for ~37 dates); `adhan-config.resolver.ts:47-92` re-sorts and `JSON.parse`s settings on every day call; `adhan.adapter.ts:299-305` computes `asrHanafi` even when Asr madhab is already `'hanafi'`. Memoize `resolveRawTimes` per `buildMonth()`, pre-parse JSON once in `loadAdhanConfig()`, and reuse `result.asr` when Hanafi.
- **[HIGH] Sequential range builds & uncached DB lookup on every public `GET /schedule`:** `src/schedule/schedule.service.ts:38-41` awaits `getMonth()` in a `for` loop instead of `Promise.all`. `ScheduleController.assertPublicMasjidActive()` (`src/schedule/schedule.controller.ts:21-26`) hits SQLite on every request before checking the in-memory cache; cache masjid active status briefly (e.g., 30–60s, invalidated on update).
- **[MEDIUM] Cache invalidation & SQLite index gaps:**
  - `PlatformService.update()` (`src/platform/platform.service.ts:152-191`) never calls `scheduleBuilder.invalidateCache(undefined, undefined, id)` after coordinate/timezone/status edits.
  - `ScheduleBuilderService.invalidateCache()` (`src/schedule-builder/schedule-builder.service.ts:568-606`) does not clear `this.inFlight`, allowing obsolete builds to populate stale-epoch cache entries.
  - `substr("startDate", 1, 10)` in `src/override/override.service.ts:45-52` defeats the composite index `@@index([masjidId, prayer, startDate, endDate])`. Store `startDate`/`endDate` as `TEXT` (`YYYY-MM-DD`) like `IqamaRuleVersion.effectiveFrom`.
  - `previewTokens` Maps in `AdhanConfigService` and `IqamaRulesService` have no max-size cap.
  - **Single-instance assumption:** In-memory cache epochs, preview tokens, and throttler counters are process-local (`app.module.ts`, `schedule-builder.service.ts`, `iqama-rules.service.ts`, `adhan-config.service.ts`); move to shared storage/DB-backed revisions before horizontal scaling.

---

## 4. Frontend Performance, PWA & API Contract (`iqama-ui`)

- **[HIGH] No route-level code splitting:** `src/App.tsx:4-16` statically imports all 10+ admin pages at the root, forcing congregants on `/` and `/widget` to download the entire admin panel. Use `React.lazy()` + `<Suspense>` for `/admin/*` and `/widget`.
- **[HIGH] 1-second full-page re-render storm:** `src/hooks/usePrayerContext.ts:106-148` updates `tick` and `countdown` every second at the page root (calling `deriveNextPrayerWithFallback` twice per second and ticking even when `simulatedNow` is frozen), re-rendering `HeroBanner` (sky curves + 80 SVG stars), `PrayerTable`, and footer every second. Isolate the 1-second countdown into a leaf component and combine the two `useMemo` calls.
- **[HIGH] `PrayerTable` uses browser-local `Date` for past/future rows & ignores `simulatedNow`:** `src/components/PrayerTable.tsx` evaluates past rows via local `new Date(year, month, day, hour, minute)` and does not receive `simulatedNow`, causing row states to disagree with the masjid timezone and simulator.
- **[HIGH] Public display never revalidates schedules after admin changes:** `src/hooks/useSchedule.ts` only fetches on date change; unattended wall displays never pick up newly saved overrides or rule updates until reload or midnight. Add modest revalidation on visibility/focus, reconnect, and a multi-minute interval.
- **[MEDIUM] Missing `AbortController` in `useSchedule`:** `src/hooks/useSchedule.ts:5-28` can overwrite state with stale out-of-order responses on rapid date switches. Pass `AbortController.signal` to `apiFetch` and clean up on unmount.
- **[MEDIUM] Offline PWA banner without cached fallback & SW update hazard:** `vite.config.ts:80-89` sets `runtimeCaching: []`, so reloading while offline loses the schedule even though `OfflineBanner` is shown (persist last-known-good public schedule with timestamp & explicit stale indicator). Also, `skipWaiting: true` + `clientsClaim: true` lacks a `controllerchange` reload handler (risking `ChunkLoadError` once code-splitting is added), and `src/main.tsx:7-14, 26` calls `registration.update()` without `.catch()` and leaves a production `console.log`.
- **[MEDIUM] API Contract Drift:**
  - `DailySchedule` returns `asr_hanafi` (`iqama-engine/src/schedule/daily-schedule.interface.ts:27`), missing from `iqama-ui/src/types/index.ts:14-36`; meanwhile `DailySchedule` lacks `timezone`, `hijri_day`, and `hijri_month`.
  - `POST /auth/login` and `/auth/google` omit `permissions` (unlike `/auth/me`), forcing a duplicated `ROLE_PERMISSIONS` map in `iqama-ui/src/logic/permissions.ts`.
- **[LOW] Minor leaks & redundant fetches:** `peekTimerRef` in `PrayerViewerPage.tsx:24, 54-58` isn't cleared on unmount; `AdminPage.tsx:135` re-fetches `listMasjids()` on every `activeMasjidId` switch; `api-client.ts:50-52` wipes the admin session on _any_ 401 (scope to admin/auth routes).

---

## 5. UX & Bilingual/RTL Audit (`iqama-ui`)

### Broken Flows & Bad UX

- **[HIGH] Wrong role check on Moon Sighting:** `src/pages/RamadanEidPage.tsx:82` checks `principal.role === 'MASJID_ADMIN'` instead of `!hasPermission(principal, 'platform:governance:write')`, exposing editable sighting buttons to `MASJID_OWNER`/`MASJID_EDITOR` that fail with 403.
- **[HIGH] Editing Eid times resets to hardcoded `06:00` sunrise & Gregorian year fallback:** `RamadanEidPage.tsx:613-632` passes `sunriseTime="06:00"` and no `initialPrayers`, overwriting saved times; `status?.hijriYear ?? new Date().getFullYear()` falls back to the Gregorian year.
- **[HIGH] Desktop Platform table mislabels `PENDING_APPROVAL` masjids as "Active" (or "Suspended"):** `src/pages/PlatformPage.tsx:632` omits `status={m.status}` on `<StatusBadge />`. Because `Masjid.isActive` defaults to `true` in `schema.prisma`, newly onboarded `PENDING_APPROVAL` masjids display as **Active** on desktop while displaying as **Pending** on mobile.
- **[HIGH] Geocoding race & silent wrong coordinates:** `src/hooks/useAddressGeocode.ts:63-79` cancels the debounce timer on address edit, but does not abort an already in-flight request until the next debounce fires, allowing stale coordinates to overwrite a newer address. `geocoding-service.ts` also requests `limit=1` and auto-writes coordinates without candidate selection or map-pin confirmation.
- **[HIGH] Single-click destructive actions without confirmation:** Suspending a masjid (`PlatformPage.tsx:558-580, 659-681`), deactivating staff (`StaffPage.tsx:230-238`), revoking a live API key (`PlatformPage.tsx:912-930`), and discarding unsaved rule drafts (`IqamaRulesPage.tsx:244-252`, `AdhanConfigPage.tsx:248-253`) execute immediately with no confirmation or undo.
- **[HIGH] Unsaved-changes data loss:** `MasjidSettingsPage.tsx` and `AdhanConfigPage.tsx` silently discard edits on tab/masjid switch without dirty-state guards.
- **[MEDIUM] `AdminAuthGate` treats network/5xx outages as logged-out:** `src/components/AdminAuthGate.tsx:54-57` clears session state on _any_ `fetchMe()` error (`else setSessionState(null)`), showing the login screen during transient API outages instead of a retryable connection error.
- **[MEDIUM] Widget bugs & dead-end states:** `WidgetPage.tsx:61-71` passes `todaySchedule` instead of `nextSchedule ?? todaySchedule` to `HeroBanner` (showing today's Fajr after Isha) and has no auto-retry on network error. Uploading a logo for a `PENDING_APPROVAL` masjid immediately clears the preview (`MasjidLogoUploader.tsx:44`). `AdhanConfigPage.tsx:329-342` leaves clickable `PrayerCard`s in read-only mode that do nothing; `MasjidSettingsPage.tsx:191-371` leaves inputs editable when `!canEditProfile`; `OverrideList.tsx:20-24` uses blocking `window.confirm` without `try/catch`.

### Bilingual / Arabic RTL

- **[CRITICAL] Multi-masjid admin pages are 95–100% hardcoded English:** `MasjidSettingsPage.tsx`, `StaffPage.tsx`, `PlatformPage.tsx`, parts of `AdminPage.tsx`, `AdminNav.tsx:210`, `AdminAuthGate.tsx:82`, and governance notices in `RamadanEidPage.tsx`/`AdhanConfigPage.tsx` bypass `useTranslation()`.
- **[HIGH] Hardcoded LTR CSS & swipe directions:** `border-l-4` (`OfflineBanner.tsx:12`), `text-left`/`text-right` (`PlatformPage.tsx:588, 597`), `file:mr-3` (`MasjidLogoUploader.tsx:124`), `ml-0 mr-auto text-left` (`HeroBanner.tsx:622`), and non-inverted RTL swipe in `DayTabBar.tsx:15-20`.
- **[MEDIUM] Mixed-direction `<bdi>` & stale Arabic copy:** `AdhanConfigPage.tsx:295` wraps an entire Arabic string in `<bdi dir="ltr">`; `src/i18n/ar.ts:377` still states Dhuhr is `12:45 / 13:45` (outdated post-permanent-DST).

---

## 6. Masjid Imam, Fiqh & Mosque Operations Review

1. **[CRITICAL] Platform-owned `AdhanConfig` & `CalendarOverride` break multi-masjid Islamic diversity**
   - `prisma/schema.prisma:92-114` makes `AdhanConfigVersion`/`Period` and `CalendarOverride` global. Masajid even in the same city legitimately follow different calculation methods (ISNA, MWL, Karachi, Umm al-Qura), primary Asr madhabs (Shafi'i vs. Hanafi), high-latitude rules, and moon-sighting criteria (local vs. FCNA vs. Saudi). Forcing Masjid al-Hidayah's Vancouver parameters (including May–Jul Isha `-6 min`) onto all partner masajid publishes incorrect prayer and Eid times.
   - **Recommendation:** Tenant-scope `AdhanConfigVersion`, `AdhanConfigPeriod`, and `CalendarOverride` (with selectable presets/platform defaults).

2. **[CRITICAL] Jumu'ah (Friday) model cannot represent real-world Friday operations**
   - `schedule-builder.service.ts:379-384` only supports a single `dhuhr.iqama` with `weekdayAdjust.fri`, and `en.ts:715` labels it `"Friday"` instead of `"Jumu'ah"`. Most urban/suburban masajid hold 2–3 Jumu'ah congregations and must display **Khutbah** and **Iqama** times separately.
   - **Recommendation:** Add a first-class per-masjid `jumuah: { label?: string; khutbah: string; iqama?: string }[]` structure.

3. **[HIGH] Fiqh & operational safety: Eid fallback placeholders (`07:00`/`08:30`) & propagation to Days 2–3 / 11–13**
   - `schedule-builder.service.ts:62-68, 228-255, 359-362` injects hardcoded placeholder times (`07:00`/`08:30`) as ordinary `eid_prayer_1`/`eid_prayer_2` fields when no `SpecialPrayer` is saved (risking congregants mistaking unconfigured placeholders for official masjid times), and propagates them across 3–4 days. **Salat al-Eid is only performed on Day 1** (1st Shawwal / 10th Dhul-Hijjah). Matching only English labels `'1st Eid Prayer'`/`'2nd Eid Prayer'` also silently drops 3rd/4th jama'ahs or Arabic labels. Omit Eid times (or flag `isProvisional: true`) until configured, and return `prayers[]` on Day 1 only.

4. **[HIGH] Hardcoded guardrails conflict with valid Fiqh practices**
   - `iqama-guardrail.ts:4-9` hardcodes `FAJR_SUNRISE_BUFFER_MIN = 60` and `IQAMA_STEP_MIN = 5`. Hanafi masajid (_Isfar_) and northern masajid in summer routinely pray Fajr 30–45 min before sunrise, and the Sunnah for Maghrib is hastening (e.g., exact `Azan + 5` like `18:08`, not rounded to `18:10`). Make guardrail buffers and 5-minute rounding tenant-configurable policies.

5. **[HIGH] Congregant glancability & Imam workflow gaps**
   - **No "Azan" / "Iqama" column headers** in `PrayerTable.tsx:300-388`, and single-time congregation events (Eid, Qiyam) render under the Azan column instead of Iqama.
   - **Hardcoded Masjid al-Hidayah branding** in `MasjidHeader.tsx:4-5`, `PublicFooter.tsx:6, 78`, and `WidgetPage.tsx:95` leaks into partner deployments.
   - **Night-of-29th-Ramadan UX:** `SightingCard.tsx` (which clearly asks _"Was the crescent sighted?"_) is unused; `RamadanEidPage` shows 3 generic tiles instead.
   - **Missing operational features:** No Ramadan `Suhoor ends`/`Iftar`/`Taraweeh` cues; no _Jam'_ (combining Maghrib+Isha for rain/snow) or emergency closure `status`/`note` on `Override`; Friday-only rule-change validation (`iqama-rules.validator.ts:239-250`) blocks Ramadan 1 / Sunday DST rule changes for partner masajid; free-text IANA timezone inputs on `OnboardingPage.tsx:113` and `MasjidSettingsPage.tsx:291-300` (replace with a searchable timezone select).

---

## 7. Locked Product Decisions & Execution Plan

### Product Decisions (Locked 2026-12-06)

- **Adhan calculation:** Calculated per masjid using each masjid's **own coordinates and IANA timezone**; Adhan calculation rules (`AdhanConfigVersion` / `AdhanConfigPeriod`) remain **platform-owned (superadmin only)**.
- **Iqama rules:** **Per-masjid** (`IqamaRuleVersion`), seeded by default from Masjid al-Hidayah's rules.
- **Moon sighting (`CalendarOverride`):** **Unified / platform-owned (superadmin only)**; partner roles are read-only, and `ScheduleBuilderService` applies the unified decision to every masjid's schedule.
- **Multi-Jumu'ah & configurable guardrails:** **Phase 2** (not in current wave).
- **Deferred until needed:** Multi-instance/Redis cache epochs & preview tokens, `Override` DateTime → `TEXT` migration, and offline PWA schedule persistence.

### Execution Waves (Recommended PR Sequence)

#### PR 1 — Backend Security & Auth Hardening (`iqama-engine`) ✅

- [x] Enforce `masjid.status === 'ACTIVE'` in `PartnerApiKeyGuard` (delegate to `AuthService.authenticateApiKey`).
- [x] Lock down Google OAuth email auto-linking (never auto-link `PLATFORM_ADMIN`, add `@@unique([adminAccountId, provider])`, check masjid suspension before writing `AuthIdentity`).
- [x] Add 60s cooldown + in-flight deduplication + `AbortSignal.timeout(5000)` + `try/catch` to Google JWKS refresh.
- [x] Fix `OnboardingController` throttling (`@Throttle({ admin: { limit: 3, ttl: 300_000 } })`) and atomic `PENDING_USER` transition inside `$transaction`.
- [x] Switch `scryptSync` → async `crypto.scrypt` and add `@MaxLength(128)` to password DTOs.
- [x] Invalidate schedule cache in `PlatformService.update` and clear `this.inFlight` in `ScheduleBuilderService.invalidateCache()`.

#### PR 2 — Timezone, Hijri, Eid & Session Route Contracts (`iqama-engine`) ✅

- [x] Fix `isDstActive()` (`dayjs-hijri` `.set()` trap + Southern Hemisphere).
- [x] Fix `hijriToGregorian()` 30th-day overflow, `HijriCalendarController` masjid timezone, and `AdhanAdapter.getPrayerTimes()` `date.getMonth()`.
- [x] Wire unified `CalendarOverride` into `ScheduleBuilderService.buildMonth()`, restrict Eid prayers to Day 1, remove misleading unlabelled `07:00`/`08:30` placeholders (omit or flag `isProvisional`), and include `timezone`, `hijri_day`, and `hijri_month` on `DailySchedule`.
- [x] Fix post-midnight Isha (`% 1440` and `1440 + m` comparison) in `iqama-guardrail.ts`, `iqama-rules.evaluator.ts`, and `adhan.adapter.ts`.
- [x] Expose session-authenticated `platform:governance:write` routes for Adhan Config (`catalog`, `preview`, `base`, `periods`, `schedule`) and unified Hijri month-length overrides (`GET`/`POST`/`DELETE`), plus return `permissions` on `POST /auth/login` and `/auth/google`.
- [x] Optimize `IqamaRulesService.preview()` and `ScheduleBuilderService.buildMonth()` (per-day Azan memoization, pre-parsed config JSON, `Promise.all` for range queries).

#### PR 3 — Frontend Timezone, Security, Performance & API Wiring (`iqama-ui`) ✅

- [x] Fix `parseMasjidTime()` (`candidate += diff`) and use runtime masjid timezone from API metadata across `useSimulator`, `usePrayerContext`, `PrayerTable`, and `HeroBanner` (including `simulatedNow` and midnight rollover on `DONE_STATE`).
- [x] Remove `VITE_PARTNER_API_KEY` from frontend builds and remove legacy `localStorage` `apiKey`; add HTTP security headers + real CSP (`frame-ancestors`) in `public/.htaccess` (and remove leaked cPanel paths & `SetEnv TZ`).
- [x] Wire `adhan-config-service.ts` and `hijri-calendar-service.ts` to the new session-authenticated engine routes; fix `RamadanEidPage.handleModalSubmit` to dispatch `submitOverride()` + `refetchStatus()`.
- [x] Add `React.lazy` route splitting for `/admin/*` and `/widget`; isolate 1-second countdown leaf component; add `AbortController` + visibility/periodic revalidation in `useSchedule`; fix `useAddressGeocode` immediate abort; distinguish network/5xx errors from 401 in `AdminAuthGate`.

#### PR 4 — UX Polish & Arabic/RTL Completeness (`iqama-ui`) ✅

- [x] Fix `PlatformPage` desktop `StatusBadge` (`status={m.status}`), `RamadanEidPage` `moonSightingReadOnly` (`platform:governance:write`), and `EidPrayerModal` preserving existing saved times (`initialPrayers`) + non-Gregorian `hijriYear` fallback.
- [x] Add confirmation prompts for destructive Suspend masjid & Deactivate admin actions in `PlatformPage`.
- [x] Add Azan/Iqama column headers in `PrayerTable` and fix `WidgetPage` after-Isha `HeroBanner` schedule + 30s auto-retry.
- [x] Fix RTL CSS/swipe directions (`OfflineBanner`, `MasjidLogoUploader`, `PlatformPage`, `DayTabBar`, `AdhanConfigPage`), translate `AdminNav` staff item (`nav.staff`), and fix stale Dhuhr copy in `ar.ts`.
- [ ] Follow-up: Full Arabic i18n extraction for remaining English strings on `MasjidSettingsPage`, `StaffPage`, `PlatformPage`, and dynamic tenant branding on public/widget pages.

#### Phase 2 (Future)

- [ ] Multi-Jumu'ah (Khutbah + Iqama), configurable guardrail policies, Ramadan `Suhoor`/`Iftar`/`Taraweeh` cues, and `Override` `note`/`status` (`NORMAL | COMBINED | CANCELLED`).
- [ ] Cross-repo OpenAPI / route-inventory CI check and searchable IANA timezone selector.
