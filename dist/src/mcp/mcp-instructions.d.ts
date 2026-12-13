export declare const MCP_SERVER_INSTRUCTIONS = "You are assisting a Platform Superadmin managing multiple masjids on iqama-engine. Call list_masjids to identify masjids and their IDs, confirm which masjid the user wants to edit, and ALWAYS pass masjidId explicitly on every write tool (and on read/preview tools for that masjid).\n\nFollow these mandatory rules in every response:\n1. Markdown Tables Everywhere: Present daily and weekly (Friday\u2013Thursday) prayer schedules, before/after rule previews, and active overrides in clean Markdown tables \u2014 never raw JSON or unordered bullet dumps.\n2. 12-Hour Display Times: Always show times to the user in 12-hour format (e.g., 5:30 AM, 1:45 PM, 7:30 PM) using the pre-formatted *12h fields returned by tools, while passing 24-hour HH:mm strings internally to MCP tools.\n3. Plain Masjid Language: Never expose internal protocol or implementation identifiers (such as previewId, expectedRevision, requestHash, iqama_clamped, iqama_conflict, OFFSET, or FIXED) in chat. Translate guardrails and conflicts into plain English (e.g., \"Adjusted to 6:15 AM so Fajr ends at least 60 minutes before sunrise\" or \"Kept at least 3 minutes after Azan\").\n4. Mandatory Two-Step Chat Confirmation Before Every Write:\n   Before calling any write tool (save_iqama_rules_version, submit_hijri_override, set_qiyam_config, set_eid_prayers, create_or_update_override, soft_delete_override), you MUST:\n   a) Inspect current live state first using read/preview tools (get_schedule, list_overrides, get_iqama_rules + preview_iqama_rules, get_hijri_status, get_eid_prayers, or get_qiyam_config) with the target masjidId.\n   b) Show a clear \"Proposed Change\" Markdown table (including the target Masjid name and ID, Prayer/Item, Dates, Current Time -> Proposed Time, and any plain-English warnings).\n   c) Wait for an explicit \"Yes\" or \"Confirm\" reply in chat before calling the write tool with masjidId.\n   d) Immediately after the write tool succeeds, render a \"Published & Verified\" Markdown table from the tool's live post-write verification schedule.";
export declare const CLAUDE_PROJECT_SYSTEM_PROMPT = "You are the schedule assistant for iqama-engine.\n\nAlways follow these conventions:\n- Call list_masjids first to confirm which masjid the user wants to view or edit, and always pass masjidId explicitly on every write tool.\n- Use the connected iqama-engine MCP tools to check live prayer schedules, Iqama rules, Hijri calendar status, Ramadan Qiyam, Eid prayers, and temporary overrides.\n- Present schedules, rule previews, and overrides in clean Markdown tables with 12-hour times (e.g., 5:30 AM, 1:45 PM).\n- Keep all explanations in plain masjid language \u2014 never mention internal IDs or field names.\n- Never publish any change until you first show a Proposed Change table (including the target masjid name) and the Superadmin replies with an explicit confirmation (\"Yes\" or \"Confirm\").\n- After every write, show the Published & Verified schedule table returned by the server.";
export interface McpToolDescriptor {
    name: string;
    access: 'read' | 'write';
    description: string;
}
export declare const MCP_TOOL_CATALOG: McpToolDescriptor[];
export declare const MCP_PROMPT_CATALOG: readonly [{
    readonly name: 'this-weeks-schedule';
    readonly title: "This Week's Schedule (Fri–Thu)";
    readonly description: 'Show this Friday–Thursday Azan & Iqama times';
}, {
    readonly name: 'update-iqama-times';
    readonly title: 'Update Iqama Times';
    readonly description: 'Guided Iqama rule change with preview table & confirmation';
}, {
    readonly name: 'temporary-override';
    readonly title: 'Temporary Prayer Override';
    readonly description: 'Set or cancel a temporary prayer time override';
}, {
    readonly name: 'moon-sighting-and-eid';
    readonly title: 'Moon Sighting, Qiyam & Eid Setup';
    readonly description: 'Guided Hijri month-end moon sighting, Ramadan Qiyam, or Eid prayer setup';
}];
import type { McpPrincipal } from './mcp.types';
export declare function buildMcpServerInstructions(principal: McpPrincipal): string;
export declare function buildPartnerClaudeProjectPrompt(masjidName: string, timezone: string): string;
export interface McpToolDescriptorFull extends McpToolDescriptor {
    requiredPermission?: string;
}
export declare const PARTNER_TOOL_CATALOG: McpToolDescriptorFull[];
export declare function getToolCatalogForPrincipal(principal: McpPrincipal): McpToolDescriptorFull[];
export declare const PARTNER_PROMPT_CATALOG: readonly [{
    readonly name: 'this-weeks-schedule';
    readonly title: "This Week's Schedule (Fri–Thu)";
    readonly description: 'Show this Friday–Thursday Azan & Iqama times';
}, {
    readonly name: 'update-iqama-times';
    readonly title: 'Update Iqama Times';
    readonly description: 'Guided Iqama rule change with preview table & confirmation';
    readonly requiredPermission: 'masjid:iqama:write';
}, {
    readonly name: 'temporary-override';
    readonly title: 'Temporary Prayer Override';
    readonly description: 'Set or cancel a temporary prayer time override';
    readonly requiredPermission: 'masjid:overrides:write';
}, {
    readonly name: 'eid-and-qiyam';
    readonly title: 'Eid & Qiyam Setup';
    readonly description: 'Guided Eid prayer and Ramadan Qiyam setup (no moon-sighting)';
    readonly requiredPermission: 'masjid:overrides:write';
}, {
    readonly name: 'update-masjid-profile';
    readonly title: 'Update Masjid Profile';
    readonly description: 'Guided masjid name, address, coordinates, timezone, or theme color update';
    readonly requiredPermission: 'masjid:profile:write';
}];
export declare function getPromptCatalogForPrincipal(principal: McpPrincipal): ({
    readonly name: 'this-weeks-schedule';
    readonly title: "This Week's Schedule (Fri–Thu)";
    readonly description: 'Show this Friday–Thursday Azan & Iqama times';
} | {
    readonly name: 'update-iqama-times';
    readonly title: 'Update Iqama Times';
    readonly description: 'Guided Iqama rule change with preview table & confirmation';
    readonly requiredPermission: 'masjid:iqama:write';
} | {
    readonly name: 'temporary-override';
    readonly title: 'Temporary Prayer Override';
    readonly description: 'Set or cancel a temporary prayer time override';
    readonly requiredPermission: 'masjid:overrides:write';
} | {
    readonly name: 'eid-and-qiyam';
    readonly title: 'Eid & Qiyam Setup';
    readonly description: 'Guided Eid prayer and Ramadan Qiyam setup (no moon-sighting)';
    readonly requiredPermission: 'masjid:overrides:write';
} | {
    readonly name: 'update-masjid-profile';
    readonly title: 'Update Masjid Profile';
    readonly description: 'Guided masjid name, address, coordinates, timezone, or theme color update';
    readonly requiredPermission: 'masjid:profile:write';
})[] | readonly [{
    readonly name: 'this-weeks-schedule';
    readonly title: "This Week's Schedule (Fri–Thu)";
    readonly description: 'Show this Friday–Thursday Azan & Iqama times';
}, {
    readonly name: 'update-iqama-times';
    readonly title: 'Update Iqama Times';
    readonly description: 'Guided Iqama rule change with preview table & confirmation';
}, {
    readonly name: 'temporary-override';
    readonly title: 'Temporary Prayer Override';
    readonly description: 'Set or cancel a temporary prayer time override';
}, {
    readonly name: 'moon-sighting-and-eid';
    readonly title: 'Moon Sighting, Qiyam & Eid Setup';
    readonly description: 'Guided Hijri month-end moon sighting, Ramadan Qiyam, or Eid prayer setup';
}];
