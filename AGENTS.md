# AGENTS.md

Guide for AI agents and human reviewers working on `iqama-engine` — a NestJS REST API for Masjid al-Hidayah (Port Coquitlam, B.C.) that computes Azan and Iqama prayer times, Hijri-calendar features, and admin overrides. Correctness of published times is the product.

For stack versions, env vars, folder layout, and the full PR review checklist, see `docs/repo-reference.md`.

## Commands

```bash
npx prisma generate && npx prisma migrate deploy && npx prisma db seed
npm run build
npm run lint        # runs eslint --fix (check git status afterwards)
npm run test        # TZ=UTC jest (*.spec.ts under src/)
npm run test:cov    # CI coverage suite
npm run test:e2e    # test/app.e2e-spec.ts (Prisma mocked)
npm run start:dev   # local watch mode (health: GET /api/v1/health)
```

## Conventions

- One NestJS module per feature; DTOs in `dto/` with `class-validator`. Global `ValidationPipe` (`whitelist: true`, `transform: true`) is in `src/app.setup.ts`.
- Spec files sit next to source (`*.spec.ts`, `fast-check` property tests). Access SQLite via `PrismaService`.
- **Time handling:** `import dayjs from '../dayjs'` and use `dayjs.tz(...)` + helpers in `src/rules/time-utils.ts`. Never call `.hour()`, `.minute()`, or `.second()` setters on a timezone-aware value (`dayjs-hijri` replaces `.set()` and drops the timezone).
- Keep `.kiro/steering/*.md` (domain rules) and `.kiro/specs/<feature>/` in sync when a rule changes. Prettier: `singleQuote`, `trailingComma: all`.

## Domain invariants

1. **Timezone:** Masjid timezone is `America/Vancouver` (UTC-7 year-round after 2026-03-08). Never infer winter/summer offsets from DST or depend on process timezone (`TZ=UTC` in tests/prod); `is_dst` is display-only (`src/schedule-builder/is-dst.ts`). Dhuhr is fixed 13:45 (Friday 13:40).
2. **Iqama >= Azan:** Iqama must never be earlier than Azan (`.kiro/steering/prayer-rules-overview.md`).
3. **Weekly window:** Fajr and Isha Iqama are held Fri–Thu: take the latest per-day result across the 7-day window (Fajr also capped by earliest `sunrise - 60 min`). Keep `getWeeklyCtx` / `buildWeeklyContext` consistent.
4. **Overrides & guardrails:** Admin overrides (`FIXED` `HH:mm` or `OFFSET` min) replace the rule result, round up to 5 min (`OverrideService.applyOverrides`), and newest wins (overlapping overrides for the same prayer return 409; SQLite date queries compare `YYYY-MM-DD` prefix with raw SQL). Fixed guardrails run after overrides on every path (Iqama >= Azan + 3 min, Fajr <= sunrise - 60 min, 5-min marks; clamped times set `iqama_clamped: true`).
5. **Cache invalidation:** `ScheduleBuilderService.getMonth` caches `schedule:YYYY-MM` in memory (10m TTL, max 100 entries). Any write affecting schedules (overrides, Azan config, moon-sighting, Qiyam config) must call `invalidateCache(...)` for affected dates.
6. **Auth & rate limits:** Every write/admin endpoint needs `@UseGuards(ApiKeyGuard)` (`x-api-key` vs `ADMIN_PASSWORD`, SHA-256 + `timingSafeEqual`; unset rejects with 401) and gets the stricter admin throttle (120 req/min vs 300 public). HTTP setup is in `src/app.setup.ts`; set `TRUST_PROXY` (`loopback` or proxy IPs/CIDRs) behind a reverse proxy.
7. **Azan source:** If any `AdhanConfigVersion` exists in DB, use config-resolved params; otherwise legacy hard-coded adapter (ISNA 15°/15°, Shafi'i, TwilightAngle, Isha -6 min May–Jul). Weekly-window lookups must use the same source as the day itself.
8. **Hijri features:** Qiyam is injected only on Hijri days 20–29 of month 9; Eid times on astronomical Eid day with fallback `07:00` and `08:30` (`.kiro/steering/hijri-calendar-module.md`).

## Iqama rules system

DB-stored `IqamaRuleVersion` (append-only, `/api/v1/admin/iqama-rules`) is the sole source of Iqama times (pipeline: base -> modifiers -> override -> fixed guardrails; pre-first-version dates use earliest version; missing/invalid rules fail with 500). See `.kiro/steering/iqama-rules-system.md`, `docs/iqama-rules-cutover-runbook.md`, and `src/iqama-rules/fixtures/iqama-snapshot.json`.

## Pull requests & commits

- Feature branches -> PR into `main` (never push directly to `main` or edit `prod`). CI runs `npm ci`, `prisma generate`, `lint`, `test:cov`, `build`.
- Keep PRs focused with tests; use short imperative commits (`feat(...): ...`, `fix(...): ...`). Never commit `.env`, DB files, or secrets.


## Multi-masjid tenancy

Tenant-owned models are Override, SpecialPrayer, QiyamConfig and IqamaRuleVersion. Partner tenant identity comes only from the authenticated session or hashed API credential, never a request body. Partner schedule generation must use the masjid record's coordinates and IANA timezone. Schedule cache and in-flight keys include tenant identity and global/tenant epochs. AdhanConfigVersion, AdhanConfigPeriod and CalendarOverride are platform-owned; partners may read but not write them. Never log passwords, hashes, API keys, session cookies or authorization headers. See README.md and docs/multi-masjid-backend-tasks.md for provisioning and migration details.


## Authentication, permissions and media

- Human browser sessions are authenticated by `AdminSessionGuard`; permission checks run after authentication through `PermissionsGuard`. Declare capabilities with `@Permissions(...)` and maintain the role matrix in `src/auth/permissions.ts`.
- Tenant IDs for non-platform roles always come from `req.principal.masjidId`. Never accept tenant identity from a body or arbitrary header for partner accounts.
- `Masjid.status` is `ACTIVE`, `PENDING_APPROVAL`, or `SUSPENDED`. Pending tenants may configure drafts; only active tenants receive API-key/public schedule access. Suspended tenants are blocked from sessions and API keys.
- Google login verifies the ID token signature and claims on the server. Use immutable Google `sub` for identity mapping; never link an unverified email. Never log ID tokens or profile credentials.
- Logo uploads must be decoded and re-encoded by Sharp, restricted to raster input formats, bounded to 2 MB and 512x512, and stored outside the public web root. Do not serve SVG or trust a client-provided MIME type.
- Local logo storage requires a persistent `UPLOAD_DIR`; never commit uploaded media or storage keys in API responses.
