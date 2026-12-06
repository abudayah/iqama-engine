# Repository Reference & Review Guide

Supplementary reference for `AGENTS.md`. Read this when you need stack versions, environment variable details, the folder layout, or the PR review checklist.

## Stack

Versions are the ranges in `package.json`; the exact versions are in `package-lock.json`.

- TypeScript `^6.0.3`, NestJS `^11` (`@nestjs/common`, `core`, `config`, `cache-manager`, `platform-express`)
- Prisma `^7.8.0` with the libSQL adapter (`@prisma/adapter-libsql`, `@libsql/client`) on SQLite
- `adhan` `^4.4.3` (prayer times), `dayjs` `^1.11.20` with timezone support, `dayjs-hijri` (Hijri dates)
- `class-validator` / `class-transformer` for DTOs, `cache-manager` `^7.2.8` for the in-memory schedule cache
- Jest `^30` with `ts-jest`, `fast-check` `^4.7.0` (property tests), `supertest`
- ESLint `^9` + Prettier `^3`; Husky runs `lint-staged` on commit
- Node `>=22.23.5` (`engines` in `package.json`; `.nvmrc` pins `22.23.5`, and CI reads `.nvmrc`). Older builds have old timezone data and get B.C. winter time wrong; the app logs a startup error if `America/Vancouver` is not UTC-7 in January of next year.

## Environment variables

See `.env.example`:

| Variable                              | Purpose                                                                |
| ------------------------------------- | ---------------------------------------------------------------------- |
| `MASJID_LATITUDE`, `MASJID_LONGITUDE` | Coordinates for the Azan calculation (defaults: Port Coquitlam)        |
| `MASJID_TIMEZONE`                     | IANA timezone, default `America/Vancouver`                             |
| `DATABASE_URL`                        | SQLite URL, e.g. `file:./prisma/db.sqlite` (required, app fails fast)  |
| `ADMIN_PASSWORD`                      | Shared admin key for `/api/v1/admin/*` and some Hijri endpoints        |
| `CORS_ORIGIN`                         | Comma-separated allowed origins, `*` for any; empty disables CORS      |
| `PORT`                                | HTTP port (default 3000)                                               |
| `TRUST_PROXY`                         | `loopback`, proxy IPs/CIDRs (or hop count, less safe); default off     |
| `GOOGLE_CLIENT_ID`                    | Google Identity Services audience for `/api/v1/auth/google`            |
| `ALLOW_GOOGLE_SIGNUP`                 | Enables new Google accounts; default `false`                           |
| `AUTO_APPROVE_SIGNUPS`                | Makes self-registered masjids active immediately; default `false`      |
| `UPLOAD_DIR`                          | Persistent local storage root for sanitized masjid logos               |
| `MCP_SUPERADMIN_TOKEN`                | Superadmin Remote MCP bearer token (>= 32 chars, `!== ADMIN_PASSWORD`) |

## Folder layout

```
src/
  adhan/             adhan library adapter (legacy hard-coded params + config-resolved params)
  adhan-config/      admin-editable Azan settings: versions + date-range periods, validator, resolver
  admin/             override CRUD, cache clear (/api/v1/admin)
  auth/              ApiKeyGuard (x-api-key)
  config/            app config (env -> config object)
  health/            /api/v1/health
  hijri-calendar/    moon-sighting override, Eid prayers, Qiyam time, Hijri utils
  mcp/               Remote MCP Streamable HTTP server (/api/v1/mcp) and platform MCP setup endpoint
  override/          OverrideService: query, CRUD + cache invalidation, apply overrides
  prisma/            PrismaService (libSQL adapter)
  rules/             iqama-guardrail.ts (fixed guardrails) and time-utils
  iqama-rules/       admin-editable Iqama rules: evaluator, validator, catalog, versions API (/api/v1/admin/iqama-rules)
  schedule/          public schedule endpoint
  throttle/          rate-limit configuration (@nestjs/throttler)
  schedule-builder/  builds a month of DailySchedule objects, caching and invalidation
  dayjs.ts           dayjs setup (plugins); import dayjs from here, not from 'dayjs'
prisma/              schema.prisma, migrations/, seed.ts (runs seed-adhan-config.ts and seed-iqama-rules.ts)
scripts/             one-off read-only checks (override guardrail, override overlaps)
docs/                operations runbook (Iqama rules deploy and rollback)
test/                e2e test
.kiro/steering/      domain rules for AI agents (read these first)
.kiro/specs/         requirements.md / design.md / tasks.md per feature
deploy.sh, .cpanel.yml, .github/workflows/   deployment
```

## How to review (checklist)

1. **Times are correct.** For rule changes, pick concrete dates (a normal day, a Friday, the first Friday of a month, 2027-01-01, a June day with a very late Isha, a day around sunrise for Fajr) and work out the expected Azan and Iqama by hand. Check rounding direction (up or down, 5-minute marks) and that Iqama is never before the Azan.
2. **Tests exist and are meaningful.** New logic has a unit test, and an invariant has a `fast-check` property where it makes sense. Existing tests were not weakened or deleted to make the change pass. If a PR changes rules or Azan inputs, check the snapshot test (`src/iqama-rules/iqama-rules.snapshot.spec.ts`): a diff means published times changed, and regenerating the fixture (`UPDATE_IQAMA_SNAPSHOT=1`) must be intended and reviewed.
3. **Run it.** `npm run build`, `npm run lint` and `npm run test` pass. Note that `npm run lint` rewrites files with `--fix`, so check `git status` afterwards.
4. **Migrations are additive.** New Prisma migrations only add tables or nullable columns; no drops, renames, or data loss without an explicit plan. `schema.prisma` and the SQL migration agree.
5. **No secrets.** No `.env`, passwords, keys, tokens or database files in the diff. New configuration is documented in `.env.example`.
6. **Auth and validation.** New write endpoints are guarded with `ApiKeyGuard` and validate input with DTOs.
7. **Cache.** Anything that changes the schedule invalidates the affected months.
8. **No silent fallbacks.** Code must not hide a failure by quietly using another source (a default time, another rule set, an empty list). If data is missing or invalid, it should fail with a clear error or log a visible warning, and a test should cover it.
9. **Docs match the code.** If a rule, endpoint or env variable changed, `README.md`, `.kiro/steering/` and the relevant `.kiro/specs/` file are updated.
