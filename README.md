# Iqama Engine

A NestJS-based REST API service that calculates Islamic prayer congregation times (Iqama) based on astronomical prayer times (Azan). The service implements custom business rules to transform raw prayer times into practical, community-friendly congregation schedules.

## 📚 Documentation

- **[Prayer Times Calculation Guide](PRAYER_TIMES_GUIDE.md)** - Complete explanation of Azan and Iqama calculations

## Overview

The Iqama Engine takes astronomical prayer times from the `adhan` library and applies sophisticated calculation rules to determine when congregational prayers should begin. These rules balance religious requirements with practical considerations like work schedules, seasonal variations, and community preferences.

### Key Features

- **Astronomical Calculations**: Uses the `adhan` library with effective-dated 2027 Greater Vancouver rules and per-prayer Azan bounds
- **Simplified Asr Rule**: Seasonal fixed times (only 4 changes per year)
- **Dynamic Fajr Rule**: Protects against sunrise with override support
- **Dual Asr Output**: Publishes majority/Shafi'i Asr and a separate `asr_hanafi` time
- **Admin Overrides**: Allows manual time adjustments for special occasions (Ramadan, holidays, etc.)
- **RESTful API**: Clean, versioned API endpoints for schedule retrieval and admin management

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                         API Layer                            │
│  ┌──────────────────┐         ┌──────────────────┐         │
│  │ Schedule         │         │ Admin            │         │
│  │ Controller       │         │ Controller       │         │
│  └──────────────────┘         └──────────────────┘         │
└─────────────────────────────────────────────────────────────┘
                    │                       │
                    ▼                       ▼
┌─────────────────────────────────────────────────────────────┐
│                      Business Logic                          │
│  ┌──────────────────┐         ┌──────────────────┐         │
│  │ Schedule         │         │ Override         │         │
│  │ Service          │         │ Service          │         │
│  └──────────────────┘         └──────────────────┘         │
│           │                                                  │
│           ▼                                                  │
│  ┌──────────────────┐                                       │
│  │ Rules Engine     │                                       │
│  │ • Fajr Rule      │                                       │
│  │ • Dhuhr Rule     │                                       │
│  │ • Asr Rule       │                                       │
│  │ • Maghrib Rule   │                                       │
│  │ • Isha Rule      │                                       │
│  │ • Friday Block   │                                       │
│  └──────────────────┘                                       │
└─────────────────────────────────────────────────────────────┘
                    │                       │
                    ▼                       ▼
┌─────────────────────────────────────────────────────────────┐
│                      Data Layer                              │
│  ┌──────────────────┐         ┌──────────────────┐         │
│  │ Schedule Builder │         │ Prisma Service   │         │
│  │ Service          │         │ (SQLite)         │         │
│  └──────────────────┘         └──────────────────┘         │
└─────────────────────────────────────────────────────────────┘
                    │                       │
                    ▼                       ▼
┌─────────────────────────────────────────────────────────────┐
│                   External Services                          │
│  ┌──────────────────────────────────────────────────────────┤
│  │ SQLite Database                                          │
│  └──────────────────────────────────────────────────────────┘
└─────────────────────────────────────────────────────────────┘
```

## Prayer Calculation Rules

### Glossary

- **Azan**: Raw astronomical prayer time calculated by the `adhan` library
- **Iqama**: Congregation start time (when the prayer actually begins)
- **CeilingToNearest5**: Round up to the nearest 5-minute boundary (e.g., 20:31 → 20:35)
- **CeilingToNearest30**: Round up to the nearest 30-minute boundary (e.g., 15:20 → 15:30)

### The Five Prayers

1. **Fajr (Dawn)** — Dynamic calculation with sunrise protection
2. **Dhuhr (Noon)** — Fixed 13:45 year-round (Friday 13:40)
3. **Asr (Afternoon)** — Clean 30-minute intervals
4. **Maghrib (Sunset)** — Simple 5-minute offset
5. **Isha (Night)** — Seasonal scaling based on sunset time

Each prayer uses its own astronomical time for maximum accuracy.

For detailed rule specifications, see `.kiro/steering/prayer-rules-overview.md` (behaviour of the seed rules) and `.kiro/steering/iqama-rules-system.md` (how the rules are stored and evaluated).

### Admin-configurable rules (iqama rule engine)

Rules can be stored in the database (`IqamaRuleVersion`, append-only, versioned by effective date) and edited through the admin API. Per prayer the pipeline is fixed:

```
base (OFFSET | FIXED_TIME | SCALED_GAP | SEASONAL)
  -> modifiers (limits, rounding, weekday adjust, weekly lock)
  -> admin override
  -> fixed guardrails
```

Fixed guardrails (constants in code, not configurable):

1. Iqama is at least Azan + 3 minutes, overrides included.
2. Fajr Iqama ends at least 60 minutes before sunrise.
3. Fajr, Dhuhr, Asr and Isha rules may only change starting on a Friday.
4. Maghrib may start any day.
5. Every final Iqama lands on a 5-minute mark (rounded up, or down for a FLOOR rule, never below Azan + 3).

When a guardrail changes a time, that prayer in the schedule response has `"iqama_clamped": true`.

Dhuhr is 13:45 year-round (Friday 13:40); British Columbia no longer changes clocks.

Dates before the first stored version (version 1 starts on 2026-11-13) use the earliest version, so past dates keep working; this means past winter Dhuhr dates now show 13:45 (Friday 13:40) instead of the old 12:45. A missing or invalid stored rule set is an explicit HTTP 500 (`IQAMA_RULES_MISSING` / `IQAMA_RULES_INVALID`), never a silent fallback. The old `IQAMA_RULES` and `IQAMA_RULES_CUTOVER` variables were removed and are ignored if still set. Overrides: the newest wins, and two overrides for the same prayer may not overlap (409). `iqama_conflict: true` marks Fajr days where Azan + 3 minutes beats the 60-minutes-before-sunrise rule.

**Admin API** (`X-API-Key`): `GET /api/v1/admin/iqama-rules`, `GET .../catalog`, `POST .../preview`, `PUT .../base`. See `.kiro/steering/iqama-rules-system.md`.

**Operations**: `npx prisma migrate deploy && npx prisma db seed` (seeds version 1), `npx ts-node scripts/check-overrides-guardrail.ts`, `npx ts-node scripts/report-override-overlaps.ts`, and the deploy/rollback steps in `docs/iqama-rules-cutover-runbook.md`.

**Security**: responses carry `helmet` headers; public routes allow 300 requests per minute per IP and all admin routes share 120 per minute (`429` beyond). Behind a reverse proxy set `TRUST_PROXY` (prefer `loopback` or the proxy's IPs/CIDRs). See `SECURITY.md`.

### 2027 unified Azan configuration

From **January 1, 2027**, the seeded base configuration uses NorthAmerica (ISNA 15°/15°), Shafi'i Asr, and the MiddleOfTheNight high-latitude rule. Its per-prayer adjustments are Fajr not before 03:15, Dhuhr +2 minutes, Maghrib +1 minute, and Isha not after 23:00. The historical Summer Isha -6 minute period is retained for 2026 only.

Prayer bounds are inclusive `HH:mm` wall-clock times in the masjid timezone. They are applied after the configured prayer offset; schedule entries set `azan_customized: true` when either an offset or a bound changes the computed Azan. The schedule response also includes `asr_hanafi`; the existing `asr.azan` remains the majority/Shafi'i time.

## API Endpoints

### Public Endpoints

#### Get Schedule for a Single Date

```http
GET /api/v1/schedule?date=YYYY-MM-DD
```

**Example:**

```bash
curl "http://localhost:3000/api/v1/schedule?date=2026-05-02"
```

**Response:**

```json
{
  "date": "2026-05-02",
  "fajr": {
    "azan": "04:15",
    "iqama": "05:30"
  },
  "dhuhr": {
    "azan": "13:10",
    "iqama": "13:30"
  },
  "asr": {
    "azan": "17:25",
    "iqama": "18:00"
  },
  "maghrib": {
    "azan": "20:45",
    "iqama": "20:50"
  },
  "isha": {
    "azan": "22:30",
    "iqama": "22:35"
  }
}
```

#### Get Schedule for a Date Range

```http
GET /api/v1/schedule?start_date=YYYY-MM-DD&end_date=YYYY-MM-DD
```

**Example:**

```bash
curl "http://localhost:3000/api/v1/schedule?start_date=2026-05-01&end_date=2026-05-07"
```

**Response:**

```json
[
  {
    "date": "2026-05-01",
    "fajr": { "azan": "04:16", "iqama": "05:30" },
    ...
  },
  {
    "date": "2026-05-02",
    "fajr": { "azan": "04:15", "iqama": "05:30" },
    ...
  }
]
```

### Admin Endpoints

All admin endpoints require authentication via the `X-API-Key` header.

#### Create Override

```http
POST /api/v1/admin/overrides
X-API-Key: your-admin-api-key
Content-Type: application/json

{
  "prayer": "fajr",
  "overrideType": "FIXED",
  "value": "05:00",
  "startDate": "2026-06-01",
  "endDate": "2026-06-30"
}
```

#### List All Overrides

```http
GET /api/v1/admin/overrides
X-API-Key: your-admin-api-key
```

#### Get Specific Override

```http
GET /api/v1/admin/overrides/:id
X-API-Key: your-admin-api-key
```

#### Delete Override

```http
DELETE /api/v1/admin/overrides/:id
X-API-Key: your-admin-api-key
```

#### Clear All Overrides

```http
DELETE /api/v1/admin/overrides
X-API-Key: your-admin-api-key
```

## Installation

### Prerequisites

- Node.js 22.23.5 or newer (see `.nvmrc`) and npm. Older builds have old timezone data and get B.C. winter time wrong

### Setup

1. **Clone the repository**

```bash
git clone https://github.com/abudayah/iqama-engine.git
cd iqama-engine
```

2. **Install dependencies**

```bash
npm install
```

3. **Configure environment variables**

Copy `.env.example` to `.env` and fill in the required values:

```bash
cp .env.example .env
```

Edit `.env` with your configuration:

```env
# Masjid Location
MASJID_LATITUDE=49.2514
MASJID_LONGITUDE=-122.7740
MASJID_TIMEZONE=America/Vancouver

# Database (SQLite)
DATABASE_URL=file:./prisma/db.sqlite

# Admin Security
ADMIN_PASSWORD=your-secure-password
```

4. **Set up the database**

```bash
npx prisma migrate deploy
npx prisma generate
```

5. **Start the service**

```bash
# Development mode with hot reload
npm run start:dev

# Production mode
npm run build
npm run start:prod
```

The API will be available at `http://localhost:3000`.

## Development

### Project Structure

```
iqama-engine/
├── src/
│   ├── adhan/              # Adhan library adapter
│   ├── admin/              # Admin endpoints & DTOs
│   ├── auth/               # API key authentication
│   ├── cache/              # Daily schedule interface
│   ├── config/             # Configuration module
│   ├── health/             # Health check endpoint
│   ├── override/           # Override management service
│   ├── prisma/             # Database service
│   ├── iqama-rules/        # Iqama rules: evaluator, validator, admin API
│   ├── rules/              # Fixed guardrails and time helpers
│   │   ├── iqama-guardrail.ts
│   │   └── time-utils.ts
│   ├── schedule/           # Schedule endpoints & service
│   ├── app.module.ts
│   └── main.ts
├── prisma/
│   └── schema.prisma       # Database schema
├── test/                   # E2E tests
└── .kiro/                  # Kiro AI configuration
    └── steering/           # Project documentation
```

### Available Scripts

```bash
# Development
npm run start:dev           # Start with hot reload
npm run start:debug         # Start with debugger

# Building
npm run build               # Compile TypeScript

# Testing
npm run test                # Run unit tests
npm run test:watch          # Run tests in watch mode
npm run test:cov            # Run tests with coverage
npm run test:e2e            # Run end-to-end tests

# Code Quality
npm run lint                # Lint and fix code
npm run format              # Format code with Prettier
```

### Testing

The project uses Jest for testing with three test types:

1. **Unit Tests** — Test individual functions and components
2. **Property-Based Tests** — Use `fast-check` to verify invariants
3. **E2E Tests** — Test complete API workflows

Run tests:

```bash
npm run test                # All unit tests
npm run test:e2e            # End-to-end tests
npm run test:cov            # With coverage report
```

## Configuration

### Masjid Location

Set your masjid's coordinates and timezone in `.env`:

```env
MASJID_LATITUDE=49.2514
MASJID_LONGITUDE=-122.7740
MASJID_TIMEZONE=America/Vancouver
```

These values are used for astronomical calculations via the `adhan` library.

### Database

The service uses SQLite with Prisma ORM. Configure the database path:

```env
DATABASE_URL=file:./prisma/db.sqlite
```

Run migrations:

```bash
npx prisma migrate deploy
```

### Admin API Security

Protect admin endpoints with a password:

```env
ADMIN_PASSWORD=your-secure-password
```

Generate a secure key:

```bash
openssl rand -hex 32
```

## Deployment

### Production Checklist

- [ ] Set `NODE_ENV=production`
- [ ] Configure production database (SQLite file or migrate to a managed DB)
  - [ ] Set a secure `ADMIN_PASSWORD`
- [ ] Configure reverse proxy (nginx, Caddy)
- [ ] Set up SSL/TLS certificates
- [ ] Configure logging and monitoring
- [ ] Set up automated backups for the SQLite database file

### Docker Deployment

(Coming soon)

### Environment Variables

See `.env.example` for all available configuration options.

## Health Check

The service provides a health check endpoint:

```http
GET /api/v1/health
```

**Response:**

```json
{
  "status": "ok"
}
```

## Contributing

### Modifying Prayer Rules

When modifying calculation rules:

1. Read the rule documentation in `.kiro/steering/prayer-rules-overview.md`
2. Understand the impact on the Friday Block mechanism
3. Test across all seasons (summer/winter extremes)
4. Update property-based tests
5. Document the change rationale

### Code Style

The project uses:

- **ESLint** for linting
- **Prettier** for formatting
- **TypeScript** strict mode

Run before committing:

```bash
npm run lint
npm run format
```

## License

MIT

## Support

For questions or issues, please contact the development team.

---

Built with [NestJS](https://nestjs.com/) • Powered by [Adhan](https://github.com/batoulapps/adhan-js) • UI: [iqama-ui](https://github.com/abudayah/iqama-ui)

## Multi-masjid partner API

The initial tenant is Masjid al-Hidayah (masjid-al-hidayah). The migration assigns existing Iqama rules, overrides, Eid prayers and Qiyam settings to it. Adhan configuration and Hijri month-length decisions remain platform-wide.

Human administrators use POST /api/v1/auth/login, POST /api/v1/auth/logout and GET /api/v1/auth/me. Sessions use HttpOnly cookies and CSRF validation. The first platform administrator is bootstrapped after migration with PLATFORM_ADMIN_USERNAME, PLATFORM_ADMIN_PASSWORD (minimum 11 characters), DATABASE_URL and npm run admin:bootstrap.

Platform admins provision masjids at /api/v1/platform/masjids, create partner admins at /api/v1/platform/masjids/:id/admins, and issue/revoke read-only API credentials at /api/v1/platform/masjids/:id/api-credentials. API keys are hashed at rest and shown only once.

Partner schedule access is GET /api/v1/schedule/partner with x-api-key. Session-authenticated partner configuration endpoints are under /api/v1/partner/admin. API-key read endpoints are under /api/v1/partner. Available API scopes are schedule:read and hijri:read. Existing public schedule and Hijri endpoints remain bound to tenant 1 for backward compatibility.

Run npx prisma migrate deploy, npx prisma generate and npx prisma db seed after backing up the database. Configure an explicit CORS_ORIGIN for cross-origin browser clients; wildcard CORS is rejected for cookie sessions.

## Google sign-in, onboarding and masjid branding

Google Identity Services ID tokens are accepted by `POST /api/v1/auth/google` as `{ "idToken": "..." }`. Configure `GOOGLE_CLIENT_ID`; the API verifies the RS256 signature against Google's published keys, audience, issuer, expiry and verified email before resolving the Google `sub` identity. Existing verified-email accounts can be linked; new accounts are disabled unless `ALLOW_GOOGLE_SIGNUP=true`.

A new Google user receives a `PENDING_USER` session and completes setup with `POST /api/v1/onboarding/masjid`. New masjids default to `PENDING_APPROVAL`; a platform administrator activates them by setting `status: "ACTIVE"` on `PATCH /api/v1/platform/masjids/:id`. Set `AUTO_APPROVE_SIGNUPS=true` only if immediate activation is intended. Pending masjids can manage their draft configuration but do not receive live API credentials or public schedules.

The permission model is enforced by `PermissionsGuard` and the typed role-to-permission matrix in `src/auth/permissions.ts`. Roles are `PLATFORM_ADMIN`, `MASJID_OWNER`, `MASJID_ADMIN`, `MASJID_EDITOR` and `PENDING_USER`; existing `MASJID_ADMIN` accounts remain supported.

Masjid logos are uploaded as multipart field `file` to `POST /api/v1/partner/admin/masjid/logo` and removed with `DELETE` on the same path. Uploads are limited to 2 MB, decoded and re-encoded to metadata-stripped 512px WebP using Sharp. The default local driver stores files under `UPLOAD_DIR` (default `./data/uploads`); mount this directory on persistent storage and back it up. Public active-tenant logos are served at `GET /api/v1/masjids/:slug/logo`. This release implements local storage; S3/R2 is a future driver.

New environment variables are documented in `.env.example`. After updating dependencies and schema, run `npm install`, `npx prisma generate`, `npx prisma migrate deploy`, then the project verification commands in `AGENTS.md`.

Masjid owners can list, create and revoke their own read-only API credentials under `/api/v1/partner/admin/api-credentials` (GET, POST, and POST `/:id/revoke`). A newly created key is returned once; only its prefix and hash are retained afterward.

## Remote MCP server (Superadmin)

A stateless Streamable HTTP MCP endpoint is mounted at `POST /api/v1/mcp` for superadmin schedule, Iqama rule, override, Hijri moon-sighting, Qiyam, and Eid management via Claude Code or Claude Desktop (`mcp-remote`). Authenticate with `MCP_SUPERADMIN_TOKEN` (minimum 32 characters, distinct from `ADMIN_PASSWORD`). Superadmins can also query `GET /api/v1/platform/mcp/setup` for configuration status, available tools/prompts, and copy-paste setup snippets. See [docs/remote-mcp-setup.md](docs/remote-mcp-setup.md).
