# Remote MCP Setup Guide (Superadmin & Claude)

`iqama-engine` exposes a stateless Streamable HTTP Remote MCP endpoint at `POST /api/v1/mcp` for **superadmin (`PLATFORM_ADMIN` / Masjid al-Hidayah)** management via Claude Code and Claude Desktop.

## 1. Server Environment Setup

Generate a dedicated bearer token (at least **32 characters** and strictly distinct from `ADMIN_PASSWORD`):

```bash
openssl rand -hex 32
```

Set it in `.env` (or your production environment):

```bash
MCP_SUPERADMIN_TOKEN="<paste-64-hex-char-token>"
```

- All read and dry-run preview tools accept an optional `masjidId` (defaulting to `1`, Masjid al-Hidayah).
- All write tools are strictly pinned to `masjidId = 1` (except `CalendarOverride`, which is platform-wide) and write `AuditLog` entries attributed to `MCP_SUPERADMIN`.
- Rate-limited under the admin bucket (`120 req/min` per IP).
- Superadmin UI metadata endpoint: `GET /api/v1/platform/mcp/setup` (session-authenticated `PLATFORM_ADMIN` only; never returns the raw token).

## 2. Connecting Claude Code

```bash
claude mcp add --transport http iqama-engine \
  https://your-api-host.example.com/api/v1/mcp \
  --header "Authorization: Bearer <MCP_SUPERADMIN_TOKEN>"
```

## 3. Connecting Claude Desktop (`mcp-remote`)

Add this entry to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "iqama-engine": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://your-api-host.example.com/api/v1/mcp",
        "--header",
        "Authorization: Bearer <MCP_SUPERADMIN_TOKEN>"
      ]
    }
  }
}
```

---

## Partner Masjid Admin OAuth 2.1 Setup

Partner roles (`MASJID_OWNER`, `MASJID_ADMIN`, `MASJID_EDITOR`) connect via **OAuth 2.1 + PKCE** exclusively — no static token.

### Partner Setup Page

Fetch the role-filtered setup card from the Admin UI or directly:

```
GET /api/v1/partner/admin/mcp/setup
```

This returns the OAuth 2.1 Connector URL, Claude Code command, role-filtered tool/prompt list, and a masjid-specific Claude Project System Prompt.

### Connecting via Claude.ai Web / Claude Desktop Connectors

1. Open the Partner MCP Setup page in the Admin UI.
2. Copy the **Connector URL** (`<API_BASE_URL>/api/v1/mcp`).
3. In Claude.ai Settings or Claude Desktop, add a new connector pointing to that URL.
4. Claude will redirect to `/admin/mcp-authorize` for OAuth consent.
5. Log in with your partner admin account and click **Authorize**.

### Connecting via Claude Code

```bash
claude mcp add --transport http iqama-engine \
  https://your-api-host.example.com/api/v1/mcp
```

Claude Code handles the OAuth 2.1 PKCE flow automatically.

### Scope and Tool Access

| Role             | Scope            | Writable Tools                              |
| :--------------- | :--------------- | :------------------------------------------ |
| `PLATFORM_ADMIN` | `mcp:superadmin` | All 15 tools (full superadmin surface)      |
| `MASJID_OWNER`   | `mcp:partner`    | Profile, Iqama rules, overrides, Qiyam, Eid |
| `MASJID_ADMIN`   | `mcp:partner`    | Profile, Iqama rules, overrides, Qiyam, Eid |
| `MASJID_EDITOR`  | `mcp:partner`    | Overrides, Qiyam, Eid only                  |

Partner tools never accept a `masjidId` parameter — they are strictly bound to the authenticated account's own masjid.

### Managing Active Connections

```
GET  /api/v1/mcp/oauth/connections          — list active sessions
POST /api/v1/mcp/oauth/connections/:id/revoke — revoke a session
```

Revoking a connection immediately invalidates the access and refresh tokens.

---

## 4. Claude Project System Prompt Template

Create a Claude Project named **Masjid al-Hidayah Schedule** and paste the following into its **Project Instructions**:

```text
You are the schedule assistant for Masjid al-Hidayah (Port Coquitlam, BC, America/Vancouver).

Always follow these conventions:
- Use the connected iqama-engine MCP tools to check live prayer schedules, Iqama rules, Hijri calendar status, Ramadan Qiyam, Eid prayers, and temporary overrides.
- Present schedules, rule previews, and overrides in clean Markdown tables with 12-hour times (e.g., 5:30 AM, 1:45 PM).
- Keep all explanations in plain masjid language — never mention internal IDs or field names.
- Never publish any change until you first show a Proposed Change table and the Imam / Superadmin replies with an explicit confirmation ("Yes" or "Confirm").
- After every write, show the Published & Verified schedule table returned by the server.
```
