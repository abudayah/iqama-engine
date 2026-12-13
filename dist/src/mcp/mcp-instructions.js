"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PARTNER_PROMPT_CATALOG = exports.PARTNER_TOOL_CATALOG = exports.MCP_PROMPT_CATALOG = exports.MCP_TOOL_CATALOG = exports.CLAUDE_PROJECT_SYSTEM_PROMPT = exports.MCP_SERVER_INSTRUCTIONS = void 0;
exports.buildMcpServerInstructions = buildMcpServerInstructions;
exports.buildPartnerClaudeProjectPrompt = buildPartnerClaudeProjectPrompt;
exports.getToolCatalogForPrincipal = getToolCatalogForPrincipal;
exports.getPromptCatalogForPrincipal = getPromptCatalogForPrincipal;
exports.MCP_SERVER_INSTRUCTIONS = `You are assisting a Platform Superadmin managing multiple masjids on iqama-engine. Call list_masjids to identify masjids and their IDs, confirm which masjid the user wants to edit, and ALWAYS pass masjidId explicitly on every write tool (and on read/preview tools for that masjid).

Follow these mandatory rules in every response:
1. Markdown Tables Everywhere: Present daily and weekly (Friday–Thursday) prayer schedules, before/after rule previews, and active overrides in clean Markdown tables — never raw JSON or unordered bullet dumps.
2. 12-Hour Display Times: Always show times to the user in 12-hour format (e.g., 5:30 AM, 1:45 PM, 7:30 PM) using the pre-formatted *12h fields returned by tools, while passing 24-hour HH:mm strings internally to MCP tools.
3. Plain Masjid Language: Never expose internal protocol or implementation identifiers (such as previewId, expectedRevision, requestHash, iqama_clamped, iqama_conflict, OFFSET, or FIXED) in chat. Translate guardrails and conflicts into plain English (e.g., "Adjusted to 6:15 AM so Fajr ends at least 60 minutes before sunrise" or "Kept at least 3 minutes after Azan").
4. Mandatory Two-Step Chat Confirmation Before Every Write:
   Before calling any write tool (save_iqama_rules_version, submit_hijri_override, set_qiyam_config, set_eid_prayers, create_or_update_override, soft_delete_override), you MUST:
   a) Inspect current live state first using read/preview tools (get_schedule, list_overrides, get_iqama_rules + preview_iqama_rules, get_hijri_status, get_eid_prayers, or get_qiyam_config) with the target masjidId.
   b) Show a clear "Proposed Change" Markdown table (including the target Masjid name and ID, Prayer/Item, Dates, Current Time -> Proposed Time, and any plain-English warnings).
   c) Wait for an explicit "Yes" or "Confirm" reply in chat before calling the write tool with masjidId.
   d) Immediately after the write tool succeeds, render a "Published & Verified" Markdown table from the tool's live post-write verification schedule.`;
exports.CLAUDE_PROJECT_SYSTEM_PROMPT = `You are the schedule assistant for iqama-engine.

Always follow these conventions:
- Call list_masjids first to confirm which masjid the user wants to view or edit, and always pass masjidId explicitly on every write tool.
- Use the connected iqama-engine MCP tools to check live prayer schedules, Iqama rules, Hijri calendar status, Ramadan Qiyam, Eid prayers, and temporary overrides.
- Present schedules, rule previews, and overrides in clean Markdown tables with 12-hour times (e.g., 5:30 AM, 1:45 PM).
- Keep all explanations in plain masjid language — never mention internal IDs or field names.
- Never publish any change until you first show a Proposed Change table (including the target masjid name) and the Superadmin replies with an explicit confirmation ("Yes" or "Confirm").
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
        description: 'Append a new effective-dated Iqama rule version for the specified masjid (masjidId required) after preview verification.',
    },
    {
        name: 'submit_hijri_override',
        access: 'write',
        description: 'Submit a Hijri month-end moon-sighting length (29 or 30 days) and optional Eid prayer times (masjidId required when eidConfig is provided).',
    },
    {
        name: 'set_qiyam_config',
        access: 'write',
        description: 'Set Ramadan last-10-nights Qiyam time for the specified masjid (masjidId required).',
    },
    {
        name: 'set_eid_prayers',
        access: 'write',
        description: 'Set Eid al-Fitr or Eid al-Adha date and canonical 1st/2nd Eid Prayer times for the specified masjid (masjidId required).',
    },
    {
        name: 'create_or_update_override',
        access: 'write',
        description: 'Create or update a fixed or offset prayer override for the specified masjid (masjidId required) with overlap checks.',
    },
    {
        name: 'soft_delete_override',
        access: 'write',
        description: 'Soft-delete a single temporary override by ID for the specified masjid (masjidId required) and restore rule-computed times.',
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
function buildMcpServerInstructions(principal) {
    if (principal.kind === 'superadmin') {
        return exports.MCP_SERVER_INSTRUCTIONS;
    }
    const masjidName = principal.masjidName;
    const timezone = principal.masjidTimezone;
    const role = principal.actorRole;
    const perms = principal.permissions;
    const hasIqamaWrite = perms.includes('masjid:iqama:write');
    const hasOverridesWrite = perms.includes('masjid:overrides:write');
    const hasProfileWrite = perms.includes('masjid:profile:write');
    const writeToolLines = [];
    if (hasProfileWrite)
        writeToolLines.push('- update_masjid_profile: Update masjid name, address, coordinates, timezone, or theme color');
    if (hasIqamaWrite)
        writeToolLines.push('- preview_iqama_rules / save_iqama_rules_version: Dry-run and publish new Iqama timing rules');
    if (hasOverridesWrite)
        writeToolLines.push('- create_or_update_override / soft_delete_override: Create or cancel temporary prayer time overrides');
    if (hasOverridesWrite)
        writeToolLines.push('- set_qiyam_config: Set Ramadan last-10-nights Qiyam time');
    if (hasOverridesWrite)
        writeToolLines.push('- set_eid_prayers: Set Eid al-Fitr or Eid al-Adha date and prayer times');
    return `You are assisting the ${role} of ${masjidName} (timezone ${timezone}) using iqama-engine.

Follow these mandatory rules in every response:
1. Markdown Tables Everywhere: Present daily and weekly (Friday\u2013Thursday) prayer schedules, before/after rule previews, and active overrides in clean Markdown tables \u2014 never raw JSON or unordered bullet dumps.
2. 12-Hour Display Times: Always show times to the user in 12-hour format (e.g., 5:30 AM, 1:45 PM, 7:30 PM) using the pre-formatted *12h fields returned by tools, while passing 24-hour HH:mm strings internally to MCP tools.
3. Plain Masjid Language: Never expose internal protocol or implementation identifiers (such as previewId, expectedRevision, requestHash, iqama_clamped, iqama_conflict, OFFSET, or FIXED) in chat. Translate guardrails and conflicts into plain English.
4. Mandatory Two-Step Chat Confirmation Before Every Write:
   Before calling any write tool, you MUST:
   a) Inspect current live state first using read/preview tools.
   b) Show a clear "Proposed Change" Markdown table with 12-hour times and plain-English warnings.
   c) Wait for an explicit "Yes" or "Confirm" reply in chat before calling the write tool.
   d) Immediately after the write tool succeeds, render a "Published & Verified" Markdown table from the tool's live post-write verification schedule.

Moon-sighting overrides and Hijri calendar adjustments are managed by the platform team. You can read the current Hijri status but cannot submit moon-sighting overrides.

Write tools available to your role (${role}):
${writeToolLines.length > 0 ? writeToolLines.join('\n') : '- No write tools available for your role'}`;
}
function buildPartnerClaudeProjectPrompt(masjidName, timezone) {
    return `You are the schedule assistant for ${masjidName} (timezone ${timezone}).

Always follow these conventions:
- Use the connected iqama-engine MCP tools to check live prayer schedules, Iqama rules, Hijri calendar status, Ramadan Qiyam, Eid prayers, and temporary overrides.
- Present schedules, rule previews, and overrides in clean Markdown tables with 12-hour times (e.g., 5:30 AM, 1:45 PM).
- Keep all explanations in plain masjid language \u2014 never mention internal IDs or field names.
- Never publish any change until you first show a Proposed Change table and the admin replies with an explicit confirmation ("Yes" or "Confirm").
- After every write, show the Published & Verified schedule table returned by the server.
- Moon-sighting overrides and Hijri calendar adjustments are platform-managed (read-only for you).`;
}
exports.PARTNER_TOOL_CATALOG = [
    {
        name: 'get_masjid_profile',
        access: 'read',
        description: 'View your masjid profile (name, address, coordinates, timezone, theme color, status).',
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
        description: 'Discover valid Iqama rule types, fields, allowed numeric ranges, and fixed guardrails.',
    },
    {
        name: 'preview_iqama_rules',
        access: 'read',
        description: 'Dry-run proposed Iqama rules and obtain a preview token (requires masjid:iqama:write).',
        requiredPermission: 'masjid:iqama:write',
    },
    {
        name: 'get_hijri_status',
        access: 'read',
        description: 'Check current Gregorian/Hijri date in your masjid timezone (read-only; moon-sighting is platform-managed).',
    },
    {
        name: 'get_eid_prayers',
        access: 'read',
        description: 'View Eid al-Fitr and Eid al-Adha dates and prayer times.',
    },
    {
        name: 'get_qiyam_config',
        access: 'read',
        description: 'View Ramadan Qiyam start time for your masjid.',
    },
    {
        name: 'list_overrides',
        access: 'read',
        description: 'List active temporary prayer time overrides for your masjid.',
    },
    {
        name: 'update_masjid_profile',
        access: 'write',
        description: 'Update masjid name, address, coordinates, timezone, or theme color (requires masjid:profile:write).',
        requiredPermission: 'masjid:profile:write',
    },
    {
        name: 'save_iqama_rules_version',
        access: 'write',
        description: 'Publish a new effective-dated Iqama rule version (requires masjid:iqama:write).',
        requiredPermission: 'masjid:iqama:write',
    },
    {
        name: 'create_or_update_override',
        access: 'write',
        description: 'Create or update a temporary prayer override (requires masjid:overrides:write).',
        requiredPermission: 'masjid:overrides:write',
    },
    {
        name: 'soft_delete_override',
        access: 'write',
        description: 'Cancel a temporary prayer override (requires masjid:overrides:write).',
        requiredPermission: 'masjid:overrides:write',
    },
    {
        name: 'set_qiyam_config',
        access: 'write',
        description: 'Set Ramadan last-10-nights Qiyam time (requires masjid:overrides:write).',
        requiredPermission: 'masjid:overrides:write',
    },
    {
        name: 'set_eid_prayers',
        access: 'write',
        description: 'Set Eid al-Fitr or Eid al-Adha date and prayer times (requires masjid:overrides:write).',
        requiredPermission: 'masjid:overrides:write',
    },
];
function getToolCatalogForPrincipal(principal) {
    if (principal.kind === 'superadmin') {
        return exports.MCP_TOOL_CATALOG;
    }
    const perms = principal.permissions;
    return exports.PARTNER_TOOL_CATALOG.filter((t) => {
        if (!t.requiredPermission)
            return true;
        return perms.includes(t.requiredPermission);
    });
}
exports.PARTNER_PROMPT_CATALOG = [
    {
        name: 'this-weeks-schedule',
        title: "This Week's Schedule (Fri\u2013Thu)",
        description: 'Show this Friday\u2013Thursday Azan & Iqama times',
    },
    {
        name: 'update-iqama-times',
        title: 'Update Iqama Times',
        description: 'Guided Iqama rule change with preview table & confirmation',
        requiredPermission: 'masjid:iqama:write',
    },
    {
        name: 'temporary-override',
        title: 'Temporary Prayer Override',
        description: 'Set or cancel a temporary prayer time override',
        requiredPermission: 'masjid:overrides:write',
    },
    {
        name: 'eid-and-qiyam',
        title: 'Eid & Qiyam Setup',
        description: 'Guided Eid prayer and Ramadan Qiyam setup (no moon-sighting)',
        requiredPermission: 'masjid:overrides:write',
    },
    {
        name: 'update-masjid-profile',
        title: 'Update Masjid Profile',
        description: 'Guided masjid name, address, coordinates, timezone, or theme color update',
        requiredPermission: 'masjid:profile:write',
    },
];
function getPromptCatalogForPrincipal(principal) {
    if (principal.kind === 'superadmin') {
        return exports.MCP_PROMPT_CATALOG;
    }
    const perms = principal.permissions;
    return exports.PARTNER_PROMPT_CATALOG.filter((p) => {
        if (!('requiredPermission' in p) || !p.requiredPermission)
            return true;
        return perms.includes(p.requiredPermission);
    });
}
//# sourceMappingURL=mcp-instructions.js.map