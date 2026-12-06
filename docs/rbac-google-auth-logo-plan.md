# RBAC, Google Sign-In / Sign-Up, and Masjid Logo Upload Plan

> **Repository:** `iqama-engine`  
> **Scope:** Backend (`NestJS` + `Prisma` + `SQLite`)  
> **Related docs:** [multi-masjid-backend-tasks.md](./multi-masjid-backend-tasks.md), [repo-reference.md](./repo-reference.md)

---

## 1. Current State & Authorization Decision

### Are we using `@nestjs/authorization`?

**No.** `iqama-engine` does not use `@nestjs/authorization` (NestJS does not ship an official `@nestjs/authorization` package; its docs recommend custom `Reflector`-based guards for RBAC, or `@casl/ability` when complex attribute-based rules are required).

The codebase **already implements lightweight custom RBAC** in `src/auth/`:

- `AdminRole = 'PLATFORM_ADMIN' | 'MASJID_ADMIN'` (`src/auth/auth.types.ts`)
- `@Roles(...)` metadata decorator (`src/auth/roles.decorator.ts`)
- `RolesGuard` using NestJS `Reflector` (`src/auth/roles.guard.ts`)
- `AdminSessionGuard` (`src/auth/admin-session.guard.ts`) for `HttpOnly` cookie sessions + `x-csrf-token` validation
- `PartnerApiKeyGuard` + `@PartnerScopes(...)` for machine-to-machine API credentials
- Explicit tenant scoping in `PartnerAdminController.tenant()` (`src/platform/partner-admin.controller.ts`)

### Should we have RBAC?

**Yes — keep and extend the existing custom NestJS RBAC rather than adding a third-party authorization framework.**

Why:

- Role + permission checks mapped to NestJS guards (`@Roles()` + `@Permissions()`) stay transparent, type-safe, zero-dependency, and easy to unit-test with Vitest.
- Multi-tenant security in this app depends primarily on **tenant scoping in every Prisma query** (`masjidId` derived strictly from `req.principal`), which an external RBAC package does not enforce automatically.
- Adding Google Sign-Up and multiple staff per masjid introduces clear role boundaries (platform governance vs. masjid owner vs. masjid editor vs. pending onboarding user) that fit a static role-to-permission matrix cleanly.

---

## 2. Target RBAC Model

### Roles

| Role                                   | Scope             | Intended User                                                                                                                            |
| -------------------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `PLATFORM_ADMIN`                       | Global            | Platform operators (governance, tenant approval/suspension, Adhan & Hijri overrides)                                                     |
| `MASJID_OWNER`                         | Single `masjidId` | Primary masjid administrator (full masjid control, logo/profile, staff invites, API keys)                                                |
| `MASJID_ADMIN`                         | Single `masjidId` | Delegated masjid administrator (Iqama rules, overrides, Eid, Qiyam, masjid profile/logo; cannot transfer ownership or deactivate masjid) |
| `MASJID_EDITOR` _(optional)_           | Single `masjidId` | Volunteer/staff who can manage daily overrides, Eid, and Qiyam, but cannot edit Iqama base rules, profile/logo, or staff                 |
| `PENDING_USER` _(or `masjidId: null`)_ | Self only         | Newly signed-up Google user who has not yet created or joined a masjid                                                                   |

> **Migration note:** Existing `MASJID_ADMIN` accounts remain valid and can either stay `MASJID_ADMIN` or be promoted to `MASJID_OWNER` for their masjid.

### Permission Matrix

Introduce a small, typed `Permission` enum and `@Permissions(...)` decorator + `PermissionsGuard` alongside `RolesGuard` so controllers declare **what capability** is required rather than duplicating role lists everywhere:

| Permission                                               | `PLATFORM_ADMIN` | `MASJID_OWNER` | `MASJID_ADMIN` | `MASJID_EDITOR` |
| -------------------------------------------------------- | :--------------: | :------------: | :------------: | :-------------: |
| `platform:masjids:manage`                                |       Yes        |       No       |       No       |       No        |
| `platform:governance:write` (Adhan / Hijri)              |       Yes        |       No       |       No       |       No        |
| `platform:governance:read`                               |       Yes        |      Yes       |      Yes       |       Yes       |
| `masjid:profile:write` (name, location, theme, **logo**) |       Yes        |      Yes       |      Yes       |       No        |
| `masjid:iqama:write`                                     |       Yes        |      Yes       |      Yes       |       No        |
| `masjid:overrides:write` (overrides, Eid, Qiyam)         |       Yes        |      Yes       |      Yes       |       Yes       |
| `masjid:staff:manage` (invites, roles)                   |       Yes        |      Yes       |       No       |       No        |
| `masjid:apikeys:manage`                                  |       Yes        |      Yes       |       No       |       No        |

### Non-Negotiable Guard Invariants

1. `AdminSessionGuard` always runs first and populates `req.principal` from the DB session.
2. `PermissionsGuard` / `RolesGuard` runs second and checks `req.principal.role` against the role-permission map.
3. Tenant resolution (`masjidId`) **always** comes from `req.principal.masjidId` for non-platform roles; `x-masjid-id` is only honored for `PLATFORM_ADMIN`.
4. Pending/suspended masjids:
   - `Masjid.status`: `PENDING_APPROVAL | ACTIVE | SUSPENDED`
   - `PENDING_APPROVAL` masjids can edit their draft profile/logo/rules in admin UI, but are **not** served on public schedule routes and cannot issue live API keys until approved by a `PLATFORM_ADMIN`.
   - `SUSPENDED` masjids are blocked from both public reads and admin writes.

---

## 3. Google Sign-In & Sign-Up Design

### Recommended Flow: Google Identity Services (ID Token) or OAuth 2.0 Auth Code + PKCE

Two viable options for `iqama-ui` (SPA) + `iqama-engine` (NestJS API):

1. **Recommended (simplest + SPA-friendly): Google Identity Services (`POST /api/v1/auth/google`)**
   - Frontend renders the official "Continue with Google" button (GIS) and receives a short-lived Google `credential` (ID token).
   - Frontend posts `{ idToken, mode?: 'signin' | 'signup' }` to `POST /api/v1/auth/google`.
   - Backend verifies the ID token using `google-auth-library` (`OAuth2Client.verifyIdToken`):
     - Validates signature against Google JWKS
     - Validates `aud === GOOGLE_CLIENT_ID`
     - Validates `iss` (`accounts.google.com` / `https://accounts.google.com`)
     - Requires `email_verified === true`
     - Uses immutable `sub` claim as the primary provider user ID (never email alone).
   - Backend creates a standard `AdminSession` and sets the existing `iqama_session` (`HttpOnly`) + `iqama_csrf` cookies.
   - **Bonus:** Avoids cross-site redirect cookie issues with `SameSite=Strict` on `iqama_session`.

2. **Alternative: Server-side OAuth 2.0 Redirect (`GET /api/v1/auth/google/start` -> `GET /api/v1/auth/google/callback`)**
   - Requires a short-lived `SameSite=Lax` state+PKCE cookie during the redirect, then exchanges `code` server-side for tokens and redirects back to `FRONTEND_ORIGIN`.
   - Choose this only if you want zero Google JS SDK on the frontend.

### Prisma Schema Changes (`prisma/schema.prisma`)

1. Update `AdminAccount`:
   - Make `passwordHash String?` (nullable for Google-only accounts; password login rejects accounts with `passwordHash == null` after running `DUMMY_PASSWORD_HASH` for constant-time behavior).
   - Add `email String? @unique`, `displayName String?`, `avatarUrl String?`.
2. Add `AuthIdentity` (supports linking Google without fragile email-only matching):
   ```prisma
   model AuthIdentity {
     id             Int          @id @default(autoincrement())
     adminAccountId Int
     adminAccount   AdminAccount @relation(fields: [adminAccountId], references: [id], onDelete: Cascade)
     provider       String       // 'google'
     providerUserId String       // Google 'sub'
     email          String
     createdAt      DateTime     @default(now())
     updatedAt      DateTime     @updatedAt

     @@unique([provider, providerUserId])
     @@index([adminAccountId])
   }
   ```
3. Add `Masjid.status` (default `'ACTIVE'` for existing rows; `'PENDING_APPROVAL'` for self-service sign-ups unless auto-approve is enabled) and optional `MasjidInvite`:
   ```prisma
   model MasjidInvite {
     id        Int       @id @default(autoincrement())
     masjidId  Int
     masjid    Masjid    @relation(fields: [masjidId], references: [id], onDelete: Cascade)
     email     String
     role      String    // 'MASJID_ADMIN' | 'MASJID_EDITOR'
     tokenHash String    @unique
     invitedBy Int
     expiresAt DateTime
     acceptedAt DateTime?
     createdAt DateTime  @default(now())

     @@index([masjidId, email])
   }
   ```

### Sign-In vs. Sign-Up Account Resolution Rules

When `POST /api/v1/auth/google` verifies `{ sub, email, email_verified, name, picture }`:

1. **Existing `AuthIdentity(provider='google', providerUserId=sub)`:**
   - Sign in the linked `AdminAccount` (checking `isActive` and masjid status).
   - Issue `AdminSession` + CSRF cookies.
   - Return `{ account, onboardingRequired: account.masjidId === null && account.role !== 'PLATFORM_ADMIN' }`.
2. **No `AuthIdentity`, but `AdminAccount` exists with matching verified `email`:**
   - Link a new `AuthIdentity` row only if `email_verified === true` and `account.isActive === true` (and log `AUTH_GOOGLE_LINKED` in `AuditLog`).
3. **No existing account, pending `MasjidInvite` for `email` (or invite token passed):**
   - Create `AdminAccount` (`passwordHash: null`, `role: invite.role`, `masjidId: invite.masjidId`) + `AuthIdentity`, mark invite accepted, issue session.
4. **Brand-new user (Self-Service Sign-Up):**
   - Controlled by feature flag `ALLOW_GOOGLE_SIGNUP=true` (returns `403` when disabled).
   - Create `AdminAccount` with `role: 'PENDING_USER'`, `masjidId: null`, unique generated `username` (derived from email/slug), `email`, `displayName`, `passwordHash: null` + `AuthIdentity`.
   - Issue session cookies and return `{ account, onboardingRequired: true }`.
5. **Onboarding endpoint (`POST /api/v1/onboarding/masjid`):**
   - Guarded by `AdminSessionGuard` + requires `role === 'PENDING_USER'` and `masjidId === null`.
   - Validates masjid name, slug, address, latitude, longitude, IANA timezone, optional `themeColor`.
   - Inside a Prisma transaction:
     - Creates `Masjid` with `status: 'PENDING_APPROVAL'` (or `'ACTIVE'` if `AUTO_APPROVE_SIGNUPS=true`).
     - Seeds default `IqamaRuleVersion` (so schedule generation never fails with 500).
     - Promotes `AdminAccount` to `role: 'MASJID_OWNER'`, `masjidId: masjid.id`.
     - Writes `AuditLog` (`MASJID_SELF_REGISTERED`).
   - Platform admins review & approve via `PATCH /api/v1/platform/masjids/:id` (`status: 'ACTIVE'`).

### Security Hardening for Google Auth

- Rate-limit `POST /api/v1/auth/google` (`@Throttle({ default: { limit: 10, ttl: 60_000 } })`) and `POST /api/v1/onboarding/masjid` (`limit: 3, ttl: 300_000`).
- Never log `idToken`, `GOOGLE_CLIENT_SECRET`, session tokens, or CSRF tokens.
- Validate `GOOGLE_CLIENT_ID` on startup if Google auth is enabled.
- Keep `POST /api/v1/auth/login` working for existing username/password accounts and `PLATFORM_ADMIN` bootstrap.

---

## 4. Masjid Logo Upload Design

### Prisma Schema Changes (`Masjid` model)

Add logo metadata fields to `Masjid`:

```prisma
logoKey       String?   // internal storage key, e.g. "logos/42/8f3a....webp"
logoUrl       String?   // public or API-served URL
logoMimeType  String?   // "image/webp" | "image/png"
logoUpdatedAt DateTime?
```

### Storage Abstraction (`src/storage/`)

Create a small `StorageModule` with a `StorageService` interface (`putObject`, `deleteObject`, `getPublicUrl`) and two drivers selected by `STORAGE_DRIVER=local|s3`:

| Driver                               | When to use                                                           | How files are served                                                                                                                                                                     |
| ------------------------------------ | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `local` _(default for SQLite pilot)_ | Single-node VPS / Docker volume (`UPLOAD_DIR`, e.g. `./data/uploads`) | Served via `GET /api/v1/masjids/:slug/logo` (or `/api/v1/assets/logos/:masjidId/:filename`) with `Cache-Control: public, max-age=86400, immutable` and `X-Content-Type-Options: nosniff` |
| `s3` _(recommended for production)_  | Cloudflare R2 / AWS S3 / MinIO                                        | Uploaded via `@aws-sdk/client-s3` and served via `STORAGE_PUBLIC_BASE_URL` (CDN)                                                                                                         |

> Using a unique random filename (`logos/<masjidId>/<uuid>.webp`) on every upload gives free cache busting whenever a masjid changes its logo.

### Upload Validation & Image Sanitization (Critical)

1. **Transport:** `FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 } })` (2 MB max).
2. **Do not trust MIME header or extension:**
   - Decode and validate image bytes with `sharp`.
   - **Allow only raster formats:** PNG, JPEG, WebP. **Reject SVG** (prevents stored XSS if served on the same origin).
3. **Normalize & sanitize with `sharp`:**
   - Strip all EXIF/ICC metadata (`.rotate()` to respect orientation, then strip metadata).
   - Resize with `fit: 'inside'`, `withoutEnlargement: true`, max `512x512`.
   - Re-encode to `webp` (quality `85`) — guarantees the output is a clean, valid image and keeps file sizes small (~10–50 KB).
4. **Cleanup:** After saving the new file and updating the DB row, best-effort delete the old `logoKey` so orphaned files do not accumulate.

### Endpoints

| Method & Path                                                       | Guards / Permissions                                                            | Behavior                                                                                                                                                                                         |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /api/v1/partner/admin/masjid/logo`                            | `AdminSessionGuard`, `PermissionsGuard`, `@Permissions('masjid:profile:write')` | Accepts `multipart/form-data` (`file`), validates/sanitizes, stores under tenant's `masjidId`, updates `Masjid`, writes `AuditLog` (`MASJID_LOGO_UPDATED`), returns `{ logoUrl, logoUpdatedAt }` |
| `DELETE /api/v1/partner/admin/masjid/logo`                          | `AdminSessionGuard`, `PermissionsGuard`, `@Permissions('masjid:profile:write')` | Deletes stored object, clears `Masjid` logo fields, writes `AuditLog` (`MASJID_LOGO_DELETED`), returns `204`                                                                                     |
| `GET /api/v1/masjids/:slug/logo` _(local driver)_                   | Public (rate-limited)                                                           | Streams sanitized logo with `Content-Type: image/webp`, `Cache-Control: public, max-age=86400`, `X-Content-Type-Options: nosniff`                                                                |
| `GET /api/v1/partner/admin/masjid` & `GET /api/v1/platform/masjids` | Existing guards                                                                 | Include `logoUrl` and `logoUpdatedAt` in response                                                                                                                                                |

> **Note on `src/app.setup.ts`:** The global `no-store` middleware currently sets `Cache-Control: no-store` on all routes. For the public logo asset route (if served by NestJS), override `Cache-Control` in the handler so browsers/display screens can cache the immutable logo URL.

---

## 5. Environment Variables

| Variable                                                                                                       | Required               | Example / Default                | Purpose                                             |
| -------------------------------------------------------------------------------------------------------------- | ---------------------- | -------------------------------- | --------------------------------------------------- |
| `GOOGLE_CLIENT_ID`                                                                                             | If Google auth enabled | `xxx.apps.googleusercontent.com` | Verifies Google ID token `aud`                      |
| `ALLOW_GOOGLE_SIGNUP`                                                                                          | No                     | `false`                          | Enables self-service Google sign-up                 |
| `AUTO_APPROVE_SIGNUPS`                                                                                         | No                     | `false`                          | If `false`, new masjids start as `PENDING_APPROVAL` |
| `STORAGE_DRIVER`                                                                                               | No                     | `local`                          | `local` or `s3`                                     |
| `UPLOAD_DIR`                                                                                                   | If `local`             | `./data/uploads`                 | Local directory for sanitized logos                 |
| `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `STORAGE_PUBLIC_BASE_URL` | If `s3`                | —                                | S3 / Cloudflare R2 configuration                    |

---

## 6. Phased Implementation Plan

### Phase 1 — RBAC Permissions Layer

- [ ] Add `Permission` type, role-to-permission map, `@Permissions(...)` decorator, and `PermissionsGuard` in `src/auth/`.
- [ ] Expand `AdminRole` to include `MASJID_OWNER`, `MASJID_EDITOR`, `PENDING_USER` (keeping `PLATFORM_ADMIN` and `MASJID_ADMIN` backward-compatible).
- [ ] Apply `@Permissions(...)` across `PlatformController` and `PartnerAdminController`.
- [ ] Add `Masjid.status` (`ACTIVE | PENDING_APPROVAL | SUSPENDED`) via additive Prisma migration (default `ACTIVE` for existing rows) and enforce it in session auth, API key auth, and public schedule reads.
- [ ] Unit tests for `PermissionsGuard` and role/status enforcement.

### Phase 2 — Google Sign-In, Sign-Up & Onboarding

- [ ] Install `google-auth-library`.
- [ ] Add `AuthIdentity` and `MasjidInvite` models + nullable `AdminAccount.passwordHash` + `email`/`displayName`/`avatarUrl` via Prisma migration.
- [ ] Implement `GoogleAuthService` (ID token verification, account lookup/linking/signup) and `POST /api/v1/auth/google`.
- [ ] Implement `POST /api/v1/onboarding/masjid` (with default Iqama rule seeding + `AuditLog`).
- [ ] Implement invite endpoints (`POST /api/v1/partner/admin/invites`, `POST /api/v1/auth/invites/accept`) if multi-admin masjid teams are needed in v1.
- [ ] Unit & e2e tests (mocking `OAuth2Client.verifyIdToken`): valid sign-in, unverified email rejected, signup disabled returns 403, signup -> onboarding -> `PENDING_APPROVAL` -> platform approval -> `ACTIVE`, password login rejected for Google-only account.

### Phase 3 — Masjid Logo Upload

- [ ] Install `sharp` and `@types/multer` (and `@aws-sdk/client-s3` when enabling S3/R2).
- [ ] Create `src/storage/` with `LocalStorageDriver` (and optional `S3StorageDriver`).
- [ ] Add `logoKey`, `logoUrl`, `logoMimeType`, `logoUpdatedAt` to `Masjid` via Prisma migration.
- [ ] Implement `MasjidLogoService` (magic-byte/sharp validation, 512×512 WebP re-encode, old-file cleanup) and `POST` / `DELETE /api/v1/partner/admin/masjid/logo` + public logo serving route (for `local` driver).
- [ ] Add `AuditLog` entries for upload/delete and expose `logoUrl` on masjid responses.
- [ ] Unit & e2e tests: valid PNG/JPEG/WebP upload, >2 MB rejected (413), SVG/non-image rejected (400), cross-tenant upload impossible (always scoped to `req.principal.masjidId`), old logo deleted on replace/delete.

### Phase 4 — Docs & Verification

- [ ] Update `docs/repo-reference.md`, `AGENTS.md`, and `.env.example` with new env vars and endpoints.
- [ ] Run full CI suite: `npx prisma generate`, `npm run lint`, `npm run test:cov`, `npm run test:e2e`, `npm run build`.

---

## 7. Open Decisions to Confirm Before Coding

1. **Google Sign-Up approval policy:** Should newly registered masjids require `PLATFORM_ADMIN` approval (`PENDING_APPROVAL`) before going live, or be `ACTIVE` immediately? _(Recommended: `PENDING_APPROVAL` by default.)_
2. **Google Auth transport:** Prefer **Google Identity Services ID token** (`POST /api/v1/auth/google`) from `iqama-ui`, or server-side **OAuth2 redirect**? _(Recommended: GIS ID token — cleaner with `SameSite=Strict` cookies.)_
3. **Logo storage target:** Start with **local disk** (`UPLOAD_DIR` behind `StorageService`) or go straight to **Cloudflare R2 / S3**?
4. **Role granularity for v1:** Do you want all 4 roles (`PLATFORM_ADMIN`, `MASJID_OWNER`, `MASJID_ADMIN`, `MASJID_EDITOR`) now, or start with `PLATFORM_ADMIN` + `MASJID_ADMIN` + `PENDING_USER`?


## Implementation decisions for this release

- Google Identity Services ID-token POST flow is used; server-side redirect OAuth is not implemented.
- Self-service masjids start in `PENDING_APPROVAL`; `AUTO_APPROVE_SIGNUPS=true` is an explicit opt-in.
- The full five-role model is introduced while retaining existing `MASJID_ADMIN` accounts.
- Local persistent-volume storage is implemented for logos. S3/R2 is intentionally deferred; `StorageService` is not presented as an S3-ready abstraction yet.
- Staff invitation acceptance is deferred. Platform administrators can still provision/manage staff; masjid owners can manage read-only API credentials.
- The branch contains implementation and focused unit coverage, but build, Prisma generation/migration, lint and the full test suite remain pending local verification. The dependency lockfile must be regenerated with `npm install` after adding Sharp before using `npm ci`.
