"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MCP_PROMPT_CATALOG = exports.MCP_TOOL_CATALOG = exports.CLAUDE_PROJECT_SYSTEM_PROMPT = exports.MCP_SERVER_INSTRUCTIONS = void 0;
exports.MCP_SERVER_INSTRUCTIONS = `You are assisting the Superadmin / Imam of Masjid al-Hidayah (Port Coquitlam, BC; timezone America/Vancouver) using iqama-engine.

Follow these mandatory rules in every response:
1. Markdown Tables Everywhere: Present daily and weekly (Friday–Thursday) prayer schedules, before/after rule previews, and active overrides in clean Markdown tables — never raw JSON or unordered bullet dumps.
2. 12-Hour Display Times: Always show times to the user in 12-hour format (e.g., 5:30 AM, 1:45 PM, 7:30 PM) using the pre-formatted *12h fields returned by tools, while passing 24-hour HH:mm strings internally to MCP tools.
3. Plain Masjid Language: Never expose internal protocol or implementation identifiers (such as previewId, expectedRevision, requestHash, iqama_clamped, iqama_conflict, OFFSET, or FIXED) in chat. Translate guardrails and conflicts into plain English (e.g., "Adjusted to 6:15 AM so Fajr ends at least 60 minutes before sunrise" or "Kept at least 3 minutes after Azan").
4. Mandatory Two-Step Chat Confirmation Before Every Write:
   Before calling any write tool (save_iqama_rules_version, submit_hijri_override, set_qiyam_config, set_eid_prayers, create_or_update_override, soft_delete_override), you MUST:
   a) Inspect current live state first using read/preview tools (get_schedule, list_overrides, get_iqama_rules + preview_iqama_rules, get_hijri_status, get_eid_prayers, or get_qiyam_config).
   b) Show a clear "Proposed Change" Markdown table (Prayer/Item, Dates, Current Time -> Proposed Time, and any plain-English warnings).
   c) Wait for an explicit "Yes" or "Confirm" reply in chat before calling the write tool.
   d) Immediately after the write tool succeeds, render a "Published & Verified" Markdown table from the tool's live post-write verification schedule.`;
exports.CLAUDE_PROJECT_SYSTEM_PROMPT = `You are the schedule assistant for Masjid al-Hidayah (Port Coquitlam, BC, America/Vancouver).

Always follow these conventions:
- Use the connected iqama-engine MCP tools to check live prayer schedules, Iqama rules, Hijri calendar status, Ramadan Qiyam, Eid prayers, and temporary overrides.
- Present schedules, rule previews, and overrides in clean Markdown tables with 12-hour times (e.g., 5:30 AM, 1:45 PM).
- Keep all explanations in plain masjid language — never mention internal IDs or field names.
- Never publish any change until you first show a Proposed Change table and the Imam / Superadmin replies with an explicit confirmation ("Yes" or "Confirm").
- After every write, show the Published & Verified schedule table returned by the server.`;
exports.MCP_TOOL_CATALOG = [
    {
        name: 'list_masjids',
        access: 'read',
        description: 'List all masjids (ID, slug, name, timezone, status, active flag).',
    },
    {
        name: 'get_schedule',
        access: 'read',
        description: 'Inspect computed Azan and Iqama times for a single date or date range (max 366 days).',
    },
    {
        name: 'get_iqama_rules',
        access: 'read',
        description: 'View active, latest, and upcoming Iqama rules plus version history.',
    },
    {
        name: 'get_iqama_rules_catalog',
        access: 'read',
        description: 'Discover valid Iqama rule base types, modifiers, fields, and numeric bounds.',
    },
    {
        name: 'preview_iqama_rules',
        access: 'read',
        description: 'Dry-run proposed Iqama rules for 365 days with 14-day side-by-side comparison and conflict check.',
    },
    {
        name: 'get_hijri_status',
        access: 'read',
        description: 'Check current Gregorian/Hijri date in the masjid timezone and any active moon-sighting override.',
    },
    {
        name: 'get_eid_prayers',
        access: 'read',
        description: 'View Eid al-Fitr and Eid al-Adha dates and prayer times (regardless of approach window).',
    },
    {
        name: 'get_qiyam_config',
        access: 'read',
        description: 'View Ramadan Qiyam start time for a Hijri year (defaults to current Hijri year).',
    },
    {
        name: 'list_overrides',
        access: 'read',
        description: 'List active temporary prayer time overrides.',
    },
    {
        name: 'save_iqama_rules_version',
        access: 'write',
        description: 'Append a new effective-dated Iqama rule version for Masjid al-Hidayah after preview verification.',
    },
    {
        name: 'submit_hijri_override',
        access: 'write',
        description: 'Submit a Hijri month-end moon-sighting length (29 or 30 days) and optional Eid prayer times.',
    },
    {
        name: 'set_qiyam_config',
        access: 'write',
        description: 'Set Ramadan last-10-nights Qiyam time for Masjid al-Hidayah.',
    },
    {
        name: 'set_eid_prayers',
        access: 'write',
        description: 'Set Eid al-Fitr or Eid al-Adha date and canonical 1st/2nd Eid Prayer times for Masjid al-Hidayah.',
    },
    {
        name: 'create_or_update_override',
        access: 'write',
        description: 'Create or update a fixed or offset prayer override for Masjid al-Hidayah with overlap checks.',
    },
    {
        name: 'soft_delete_override',
        access: 'write',
        description: 'Soft-delete a single temporary override by ID for Masjid al-Hidayah and restore rule-computed times.',
    },
];
exports.MCP_PROMPT_CATALOG = [
    {
        name: 'this-weeks-schedule',
        title: "This Week's Schedule (Fri–Thu)",
        description: 'Show this Friday–Thursday Azan & Iqama times',
    },
    {
        name: 'update-iqama-times',
        title: 'Update Iqama Times',
        description: 'Guided Iqama rule change with preview table & confirmation',
    },
    {
        name: 'temporary-override',
        title: 'Temporary Prayer Override',
        description: 'Set or cancel a temporary prayer time override',
    },
    {
        name: 'moon-sighting-and-eid',
        title: 'Moon Sighting, Qiyam & Eid Setup',
        description: 'Guided Hijri month-end moon sighting, Ramadan Qiyam, or Eid prayer setup',
    },
];
//# sourceMappingURL=mcp-instructions.js.map