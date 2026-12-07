"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.McpToolsService = void 0;
const common_1 = require("@nestjs/common");
const mcp_js_1 = require("@modelcontextprotocol/sdk/server/mcp.js");
const zod_1 = require("zod");
const dayjs_1 = __importDefault(require("../dayjs"));
const prisma_service_1 = require("../prisma/prisma.service");
const platform_service_1 = require("../platform/platform.service");
const schedule_service_1 = require("../schedule/schedule.service");
const schedule_builder_service_1 = require("../schedule-builder/schedule-builder.service");
const iqama_rules_service_1 = require("../iqama-rules/iqama-rules.service");
const calendar_override_service_1 = require("../hijri-calendar/calendar-override.service");
const qiyam_config_service_1 = require("../hijri-calendar/qiyam-config.service");
const hijri_utils_1 = require("../hijri-calendar/hijri-utils");
const override_service_1 = require("../override/override.service");
const mcp_formatters_1 = require("./mcp-formatters");
const mcp_instructions_1 = require("./mcp-instructions");
const PRIMARY_MASJID_ID = 1;
const MAX_RANGE_DAYS = 366;
const MAX_VERIFICATION_SLICE_DAYS = 14;
const FAR_FUTURE_EFFECTIVE_FROM_DAYS = 60;
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_24H_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const OFFSET_RE = /^[+-]?\d+$/;
const THEME_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
function isValidYmd(value) {
    if (!YMD_RE.test(value))
        return false;
    const d = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
function addDaysYmd(ymd, days) {
    const d = new Date(`${ymd}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}
function ymdOf(v) {
    return (v instanceof Date ? v.toISOString() : String(v)).slice(0, 10);
}
function isValidIanaTimezone(tz) {
    try {
        Intl.DateTimeFormat(undefined, { timeZone: tz });
        return true;
    }
    catch {
        return false;
    }
}
const ymdSchema = zod_1.z
    .string()
    .regex(YMD_RE, 'Date must be in YYYY-MM-DD format')
    .refine(isValidYmd, 'Date must be a valid calendar date');
const time24hSchema = zod_1.z
    .string()
    .regex(TIME_24H_RE, 'Time must be in 24-hour HH:mm format');
const masjidIdOptionalSchema = zod_1.z
    .number()
    .int()
    .min(1)
    .optional()
    .describe('Masjid ID (defaults to 1, Masjid al-Hidayah)');
const prayerNameSchema = zod_1.z.enum(PRAYERS);
const ruleBaseSchema = zod_1.z.discriminatedUnion('type', [
    zod_1.z.object({
        type: zod_1.z.literal('OFFSET'),
        minutes: zod_1.z.number().int(),
    }),
    zod_1.z.object({
        type: zod_1.z.literal('FIXED_TIME'),
        time: time24hSchema,
    }),
    zod_1.z.object({
        type: zod_1.z.literal('SCALED_GAP'),
        points: zod_1.z
            .array(zod_1.z.object({
            azan: time24hSchema,
            gapMinutes: zod_1.z.number().int(),
        }))
            .min(2),
    }),
    zod_1.z.object({
        type: zod_1.z.literal('SEASONAL'),
        segments: zod_1.z
            .array(zod_1.z.object({
            start: zod_1.z.discriminatedUnion('kind', [
                zod_1.z.object({
                    kind: zod_1.z.literal('DATE'),
                    month: zod_1.z.number().int().min(1).max(12),
                    day: zod_1.z.number().int().min(1).max(31),
                }),
                zod_1.z.object({
                    kind: zod_1.z.literal('FIRST_FRIDAY'),
                    month: zod_1.z.number().int().min(1).max(12),
                }),
            ]),
            time: time24hSchema,
        }))
            .min(1),
    }),
]);
const prayerRuleSchema = zod_1.z.object({
    base: ruleBaseSchema,
    limits: zod_1.z
        .object({
        minAfterAzan: zod_1.z.number().int().optional(),
        latestBeforeSunrise: zod_1.z.number().int().optional(),
    })
        .optional(),
    rounding: zod_1.z
        .object({
        mode: zod_1.z.enum(['CEIL', 'FLOOR', 'NEAREST']),
        step: zod_1.z.number().int(),
    })
        .optional(),
    weekdayAdjust: zod_1.z
        .object({
        SUN: zod_1.z.number().int().optional(),
        MON: zod_1.z.number().int().optional(),
        TUE: zod_1.z.number().int().optional(),
        WED: zod_1.z.number().int().optional(),
        THU: zod_1.z.number().int().optional(),
        FRI: zod_1.z.number().int().optional(),
        SAT: zod_1.z.number().int().optional(),
    })
        .optional(),
    weeklyLock: zod_1.z.boolean().optional(),
});
const ruleSetSchema = zod_1.z.object({
    fajr: prayerRuleSchema,
    dhuhr: prayerRuleSchema,
    asr: prayerRuleSchema,
    maghrib: prayerRuleSchema,
    isha: prayerRuleSchema,
});
function formatErrorMessage(err) {
    if (err instanceof common_1.HttpException) {
        const res = err.getResponse();
        if (typeof res === 'string')
            return res;
        if (res && typeof res === 'object') {
            const payload = res;
            const base = typeof payload['message'] === 'string'
                ? payload['message']
                : err.message;
            const details = Array.isArray(payload['errors'])
                ? ` Details: ${JSON.stringify(payload['errors'])}`
                : '';
            return `${base}${details}`;
        }
        return err.message;
    }
    return err instanceof Error ? err.message : String(err);
}
function okResult(data) {
    return {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
    };
}
function errorResult(err) {
    return {
        isError: true,
        content: [{ type: 'text', text: formatErrorMessage(err) }],
    };
}
let McpToolsService = class McpToolsService {
    prisma;
    platformService;
    scheduleService;
    scheduleBuilder;
    iqamaRulesService;
    calendarOverrideService;
    qiyamConfigService;
    overrideService;
    constructor(prisma, platformService, scheduleService, scheduleBuilder, iqamaRulesService, calendarOverrideService, qiyamConfigService, overrideService) {
        this.prisma = prisma;
        this.platformService = platformService;
        this.scheduleService = scheduleService;
        this.scheduleBuilder = scheduleBuilder;
        this.iqamaRulesService = iqamaRulesService;
        this.calendarOverrideService = calendarOverrideService;
        this.qiyamConfigService = qiyamConfigService;
        this.overrideService = overrideService;
    }
    async requireMasjid(masjidId) {
        const masjid = await this.prisma.masjid.findUnique({
            where: { id: masjidId },
            select: {
                id: true,
                slug: true,
                name: true,
                timezone: true,
                status: true,
                isActive: true,
            },
        });
        if (!masjid) {
            throw new Error(`Masjid #${masjidId} not found.`);
        }
        if (!masjid.isActive) {
            throw new Error(`Masjid #${masjidId} (${masjid.name}) is inactive.`);
        }
        return masjid;
    }
    async requireMasjidFull(masjidId) {
        const masjid = await this.prisma.masjid.findUnique({
            where: { id: masjidId },
            select: {
                id: true,
                slug: true,
                name: true,
                address: true,
                latitude: true,
                longitude: true,
                timezone: true,
                themeColor: true,
                status: true,
                isActive: true,
            },
        });
        if (!masjid) {
            throw new Error(`Masjid #${masjidId} not found.`);
        }
        if (!masjid.isActive) {
            throw new Error(`Masjid #${masjidId} (${masjid.name}) is inactive.`);
        }
        return masjid;
    }
    async writeAuditLog(principal, entry) {
        const actorId = principal?.actorId ?? null;
        const actorRole = principal?.actorRole ?? 'MCP_SUPERADMIN';
        let afterJson = entry.afterJson;
        if (afterJson !== undefined &&
            afterJson !== null &&
            typeof afterJson === 'object' &&
            !Array.isArray(afterJson)) {
            afterJson = { ...afterJson, via: 'mcp' };
        }
        await this.prisma.auditLog.create({
            data: {
                actorId,
                actorRole,
                masjidId: entry.masjidId,
                action: entry.action,
                resourceType: entry.resourceType,
                resourceId: entry.resourceId ?? null,
                beforeJson: entry.beforeJson !== undefined
                    ? JSON.stringify(entry.beforeJson)
                    : null,
                afterJson: afterJson !== undefined ? JSON.stringify(afterJson) : null,
            },
        });
    }
    async fetchLiveScheduleSlice(startDate, endDate, masjidId = PRIMARY_MASJID_ID) {
        const totalDays = (0, dayjs_1.default)(endDate).diff((0, dayjs_1.default)(startDate), 'day') + 1;
        const cappedEnd = totalDays > MAX_VERIFICATION_SLICE_DAYS
            ? addDaysYmd(startDate, MAX_VERIFICATION_SLICE_DAYS - 1)
            : endDate;
        const days = await this.scheduleService.getScheduleForRange(startDate, cappedEnd, masjidId);
        return {
            from: startDate,
            to: cappedEnd,
            totalRangeDays: totalDays,
            truncated: totalDays > MAX_VERIFICATION_SLICE_DAYS,
            days: days.map(mcp_formatters_1.formatScheduleDay),
        };
    }
    validateOverrideFields(overrideType, value, startDate, endDate) {
        if (overrideType === 'FIXED' && !TIME_24H_RE.test(value)) {
            throw new Error('FIXED override value must be in 24-hour HH:mm format (e.g., 04:30).');
        }
        if (overrideType === 'OFFSET' && !OFFSET_RE.test(value)) {
            throw new Error('OFFSET override value must be an integer number of minutes (e.g., +15 or -10).');
        }
        if (endDate < startDate) {
            throw new Error('endDate must be on or after startDate.');
        }
    }
    createServer(principal) {
        const isSuperadmin = !principal || principal.kind === 'superadmin';
        const instructions = principal
            ? (0, mcp_instructions_1.buildMcpServerInstructions)(principal)
            : mcp_instructions_1.MCP_SERVER_INSTRUCTIONS;
        const server = new mcp_js_1.McpServer({
            name: 'iqama-engine-superadmin-mcp',
            version: '1.0.0',
        }, {
            instructions,
        });
        if (isSuperadmin) {
            this.registerReadTools(server);
            this.registerWriteTools(server, principal ?? null);
            this.registerPrompts(server);
        }
        else {
            const partnerPrincipal = principal;
            this.registerPartnerReadTools(server, partnerPrincipal);
            this.registerPartnerWriteTools(server, partnerPrincipal);
            this.registerPartnerPrompts(server, partnerPrincipal);
        }
        return server;
    }
    registerReadTools(server) {
        const readAnnotations = {
            readOnlyHint: true,
            openWorldHint: false,
        };
        server.registerTool('list_masjids', {
            title: 'List Masjids',
            description: 'List configured masjids (id, slug, name, timezone, status, isActive).',
            inputSchema: {},
            annotations: readAnnotations,
        }, async () => {
            try {
                const masjids = await this.platformService.list();
                const safe = masjids.map((m) => ({
                    id: m.id,
                    slug: m.slug,
                    name: m.name,
                    address: m.address,
                    latitude: m.latitude,
                    longitude: m.longitude,
                    timezone: m.timezone,
                    status: m.status,
                    isActive: m.isActive,
                }));
                return okResult({ masjids: safe });
            }
            catch (err) {
                return errorResult(err);
            }
        });
        server.registerTool('get_schedule', {
            title: 'Get Prayer Schedule',
            description: 'Get computed Azan and Iqama schedule for a single date or date range (max 366 days).',
            inputSchema: {
                masjidId: masjidIdOptionalSchema,
                date: ymdSchema.optional().describe('Single date (YYYY-MM-DD)'),
                start_date: ymdSchema
                    .optional()
                    .describe('Range start date (YYYY-MM-DD)'),
                end_date: ymdSchema
                    .optional()
                    .describe('Range end date (YYYY-MM-DD, inclusive)'),
            },
            annotations: readAnnotations,
        }, async ({ masjidId, date, start_date, end_date }) => {
            try {
                const targetMasjidId = masjidId ?? PRIMARY_MASJID_ID;
                const masjid = await this.requireMasjid(targetMasjidId);
                if (date && (start_date || end_date)) {
                    throw new Error("Cannot use 'date' together with 'start_date' or 'end_date'.");
                }
                if ((start_date && !end_date) || (!start_date && end_date)) {
                    throw new Error("'start_date' and 'end_date' must be provided together.");
                }
                if (!date && !start_date && !end_date) {
                    throw new Error("Provide either 'date' or both 'start_date' and 'end_date'.");
                }
                if (start_date && end_date) {
                    if (start_date > end_date) {
                        throw new Error("'start_date' must not be after 'end_date'.");
                    }
                    const rangeDays = (0, dayjs_1.default)(end_date).diff((0, dayjs_1.default)(start_date), 'day') + 1;
                    if (rangeDays > MAX_RANGE_DAYS) {
                        throw new Error(`Date range must not exceed ${MAX_RANGE_DAYS} days (requested ${rangeDays}).`);
                    }
                    const schedules = await this.scheduleService.getScheduleForRange(start_date, end_date, targetMasjidId);
                    return okResult({
                        masjid: {
                            id: masjid.id,
                            name: masjid.name,
                            timezone: masjid.timezone,
                        },
                        days: schedules.map(mcp_formatters_1.formatScheduleDay),
                    });
                }
                const schedule = await this.scheduleService.getScheduleForDate(date, targetMasjidId);
                return okResult({
                    masjid: {
                        id: masjid.id,
                        name: masjid.name,
                        timezone: masjid.timezone,
                    },
                    day: (0, mcp_formatters_1.formatScheduleDay)(schedule),
                });
            }
            catch (err) {
                return errorResult(err);
            }
        });
        server.registerTool('get_iqama_rules', {
            title: 'Get Iqama Rules',
            description: 'View active, latest, and upcoming Iqama rule versions and history summary.',
            inputSchema: {
                masjidId: masjidIdOptionalSchema,
                versionId: zod_1.z
                    .number()
                    .int()
                    .min(1)
                    .optional()
                    .describe('Optional specific historical version ID to inspect its full rules'),
            },
            annotations: readAnnotations,
        }, async ({ masjidId, versionId }) => {
            try {
                const targetMasjidId = masjidId ?? PRIMARY_MASJID_ID;
                await this.requireMasjid(targetMasjidId);
                const config = await this.iqamaRulesService.getConfig(targetMasjidId);
                let requestedVersion;
                if (versionId !== undefined) {
                    const match = config.versions.find((v) => v.id === versionId);
                    if (!match) {
                        throw new Error(`IqamaRuleVersion #${versionId} not found for masjid #${targetMasjidId}.`);
                    }
                    requestedVersion = {
                        id: match.id,
                        effectiveFrom: match.effectiveFrom,
                        createdAt: match.createdAt,
                        createdBy: match.createdBy,
                        reason: match.reason,
                        rules: JSON.parse(match.settings),
                    };
                }
                return okResult({
                    mode: config.mode,
                    currentRevision: config.currentRevision,
                    today: config.today,
                    timezone: config.timezone,
                    defaultEffectiveFrom: config.defaultEffectiveFrom,
                    effective: config.effective,
                    latest: config.latest,
                    upcoming: config.upcoming,
                    versions: config.versions.map((v) => ({
                        id: v.id,
                        effectiveFrom: v.effectiveFrom,
                        createdAt: v.createdAt,
                        createdBy: v.createdBy,
                        reason: v.reason,
                    })),
                    ...(requestedVersion ? { requestedVersion } : {}),
                });
            }
            catch (err) {
                return errorResult(err);
            }
        });
        server.registerTool('get_iqama_rules_catalog', {
            title: 'Get Iqama Rules Catalog',
            description: 'Discover valid Iqama rule types, fields, allowed numeric ranges, and fixed guardrails.',
            inputSchema: {},
            annotations: readAnnotations,
        }, async () => {
            try {
                return okResult(this.iqamaRulesService.getCatalog());
            }
            catch (err) {
                return errorResult(err);
            }
        });
        server.registerTool('preview_iqama_rules', {
            title: 'Preview Iqama Rules',
            description: 'Dry-run a proposed RuleSet against the live schedule and obtain a single-use preview token and 14-day comparison.',
            inputSchema: {
                masjidId: masjidIdOptionalSchema,
                rules: ruleSetSchema.describe('Complete RuleSet for all 5 prayers'),
                effectiveFrom: ymdSchema
                    .optional()
                    .describe('Optional effective start date (YYYY-MM-DD)'),
            },
            annotations: readAnnotations,
        }, async ({ masjidId, rules, effectiveFrom }) => {
            try {
                const targetMasjidId = masjidId ?? PRIMARY_MASJID_ID;
                await this.requireMasjid(targetMasjidId);
                const preview = await this.iqamaRulesService.preview({
                    settings: JSON.stringify(rules),
                    effectiveFrom,
                }, targetMasjidId);
                return okResult({
                    previewId: preview.previewId,
                    currentRevision: preview.currentRevision,
                    effectiveFrom: preview.effectiveFrom,
                    warnings: preview.warnings,
                    conflicts: (0, mcp_formatters_1.formatPreviewConflicts)(preview.conflicts),
                    summary: preview.summary,
                    days: (0, mcp_formatters_1.formatPreviewDays)(preview.days),
                });
            }
            catch (err) {
                return errorResult(err);
            }
        });
        server.registerTool('get_hijri_status', {
            title: 'Get Hijri Calendar Status',
            description: 'Get current Gregorian and Hijri date in the masjid timezone and any active moon-sighting override.',
            inputSchema: {
                masjidId: masjidIdOptionalSchema,
            },
            annotations: readAnnotations,
        }, async ({ masjidId }) => {
            try {
                const targetMasjidId = masjidId ?? PRIMARY_MASJID_ID;
                const masjid = await this.requireMasjid(targetMasjidId);
                const status = await this.calendarOverrideService.getStatus(masjid.timezone);
                return okResult({
                    masjid: {
                        id: masjid.id,
                        name: masjid.name,
                        timezone: masjid.timezone,
                    },
                    gregorianDate: status.gregorianDate,
                    hijriYear: status.hijriYear,
                    hijriMonth: status.hijriMonth,
                    hijriDay: status.hijriDay,
                    hasOverride: status.hasOverride,
                    overrideLength: status.overrideLength,
                });
            }
            catch (err) {
                return errorResult(err);
            }
        });
        server.registerTool('get_eid_prayers', {
            title: 'Get Eid Prayers',
            description: 'Get configured Eid al-Fitr and Eid al-Adha dates and times (regardless of approach window).',
            inputSchema: {
                masjidId: masjidIdOptionalSchema,
            },
            annotations: readAnnotations,
        }, async ({ masjidId }) => {
            try {
                const targetMasjidId = masjidId ?? PRIMARY_MASJID_ID;
                const masjid = await this.requireMasjid(targetMasjidId);
                const today = (0, dayjs_1.default)().tz(masjid.timezone).format('YYYY-MM-DD');
                const records = await this.calendarOverrideService.getEidPrayers(today, true, targetMasjidId, masjid.timezone);
                return okResult({
                    masjid: {
                        id: masjid.id,
                        name: masjid.name,
                        timezone: masjid.timezone,
                    },
                    today,
                    eidPrayers: records.map((r) => ({
                        type: r.type,
                        date: r.date,
                        source: r.source,
                        prayers: r.prayers.map((p) => ({
                            label: p.label,
                            time: p.time,
                            time12h: (0, mcp_formatters_1.formatTime12h)(p.time),
                        })),
                    })),
                });
            }
            catch (err) {
                return errorResult(err);
            }
        });
        server.registerTool('get_qiyam_config', {
            title: 'Get Ramadan Qiyam Config',
            description: 'View Ramadan Qiyam start time for an optional Hijri year (defaults to current Hijri year in masjid timezone).',
            inputSchema: {
                masjidId: masjidIdOptionalSchema,
                hijriYear: zod_1.z
                    .number()
                    .int()
                    .min(1400)
                    .max(1600)
                    .optional()
                    .describe('Hijri year (defaults to current Hijri year)'),
            },
            annotations: readAnnotations,
        }, async ({ masjidId, hijriYear }) => {
            try {
                const targetMasjidId = masjidId ?? PRIMARY_MASJID_ID;
                const masjid = await this.requireMasjid(targetMasjidId);
                const targetYear = hijriYear ?? (0, hijri_utils_1.getHijriComponents)((0, dayjs_1.default)().tz(masjid.timezone)).year;
                const config = await this.qiyamConfigService.getForYear(targetYear, targetMasjidId);
                return okResult({
                    masjid: {
                        id: masjid.id,
                        name: masjid.name,
                        timezone: masjid.timezone,
                    },
                    hijriYear: targetYear,
                    configured: config !== null,
                    qiyam: config
                        ? {
                            hijriYear: config.hijri_year,
                            start_time: config.start_time,
                            start_time_12h: (0, mcp_formatters_1.formatTime12h)(config.start_time),
                        }
                        : null,
                });
            }
            catch (err) {
                return errorResult(err);
            }
        });
        server.registerTool('list_overrides', {
            title: 'List Active Prayer Overrides',
            description: 'List all active (non-deleted) single-day or date-range prayer overrides.',
            inputSchema: {
                masjidId: masjidIdOptionalSchema,
            },
            annotations: readAnnotations,
        }, async ({ masjidId }) => {
            try {
                const targetMasjidId = masjidId ?? PRIMARY_MASJID_ID;
                const masjid = await this.requireMasjid(targetMasjidId);
                const overrides = await this.overrideService.listOverrides(targetMasjidId);
                return okResult({
                    masjid: {
                        id: masjid.id,
                        name: masjid.name,
                        timezone: masjid.timezone,
                    },
                    overrides: overrides.map((o) => ({
                        id: o.id,
                        prayer: o.prayer,
                        overrideType: o.overrideType,
                        value: o.value,
                        ...(o.overrideType === 'FIXED'
                            ? { value12h: (0, mcp_formatters_1.formatTime12h)(o.value) }
                            : {}),
                        startDate: ymdOf(o.startDate),
                        endDate: ymdOf(o.endDate),
                        createdAt: o.createdAt,
                        updatedAt: o.updatedAt,
                    })),
                });
            }
            catch (err) {
                return errorResult(err);
            }
        });
    }
    registerWriteTools(server, principal = null) {
        const writeAnnotations = {
            readOnlyHint: false,
            destructiveHint: true,
            openWorldHint: false,
        };
        server.registerTool('save_iqama_rules_version', {
            title: 'Save Iqama Rules Version',
            description: 'Append a new effective-dated Iqama rule version for Masjid al-Hidayah (masjidId=1) using a previewId from preview_iqama_rules.',
            inputSchema: {
                rules: ruleSetSchema.describe('Exact RuleSet passed to preview'),
                previewId: zod_1.z
                    .string()
                    .min(1)
                    .describe('Single-use previewId from preview_iqama_rules'),
                expectedRevision: zod_1.z
                    .number()
                    .int()
                    .min(0)
                    .describe('currentRevision from preview_iqama_rules'),
                effectiveFrom: ymdSchema
                    .optional()
                    .describe('Effective date (YYYY-MM-DD), matching the preview'),
                reason: zod_1.z
                    .string()
                    .max(500)
                    .optional()
                    .describe('Short reason for the rule change'),
                acknowledgeConflicts: zod_1.z
                    .boolean()
                    .optional()
                    .describe('Required true when Fajr sunrise conflicts exist'),
                allowFarFutureEffectiveFrom: zod_1.z
                    .boolean()
                    .optional()
                    .describe('Required true when effectiveFrom is more than 60 days in the future'),
            },
            annotations: writeAnnotations,
        }, async ({ rules, previewId, expectedRevision, effectiveFrom, reason, acknowledgeConflicts, allowFarFutureEffectiveFrom, }) => {
            try {
                const masjid = await this.requireMasjid(PRIMARY_MASJID_ID);
                const today = (0, dayjs_1.default)().tz(masjid.timezone).format('YYYY-MM-DD');
                if (effectiveFrom &&
                    (0, dayjs_1.default)(effectiveFrom).diff((0, dayjs_1.default)(today), 'day') >
                        FAR_FUTURE_EFFECTIVE_FROM_DAYS &&
                    !allowFarFutureEffectiveFrom) {
                    throw new Error(`effectiveFrom (${effectiveFrom}) is more than ${FAR_FUTURE_EFFECTIVE_FROM_DAYS} days ahead. Future versions lock out earlier effective dates; pass allowFarFutureEffectiveFrom: true to proceed.`);
                }
                const createdBy = principal?.email
                    ? `mcp:${principal.email}`
                    : 'mcp-superadmin';
                const version = await this.iqamaRulesService.createVersion({
                    settings: JSON.stringify(rules),
                    previewId,
                    expectedRevision,
                    effectiveFrom,
                    reason,
                    acknowledgeConflicts,
                }, createdBy, PRIMARY_MASJID_ID);
                await this.writeAuditLog(principal, {
                    masjidId: PRIMARY_MASJID_ID,
                    action: 'IQAMA_RULE_VERSION_CREATED',
                    resourceType: 'IqamaRuleVersion',
                    resourceId: String(version.id),
                    afterJson: {
                        effectiveFrom: version.effectiveFrom,
                        reason: version.reason,
                        createdBy,
                    },
                });
                const liveSchedule = await this.fetchLiveScheduleSlice(version.effectiveFrom, addDaysYmd(version.effectiveFrom, 6), PRIMARY_MASJID_ID);
                return okResult({
                    saved: true,
                    masjidId: PRIMARY_MASJID_ID,
                    version: {
                        id: version.id,
                        effectiveFrom: version.effectiveFrom,
                        reason: version.reason,
                        createdBy: version.createdBy,
                    },
                    liveSchedule,
                });
            }
            catch (err) {
                return errorResult(err);
            }
        });
        server.registerTool('submit_hijri_override', {
            title: 'Submit Hijri Moon-Sighting Override',
            description: 'Set a Hijri month length (29 or 30 days) platform-wide and optionally configure Eid prayer times for Masjid al-Hidayah.',
            inputSchema: {
                hijriYear: zod_1.z.number().int().min(1400).max(1600),
                hijriMonth: zod_1.z.number().int().min(1).max(12),
                length: zod_1.z.union([zod_1.z.literal(29), zod_1.z.literal(30)]),
                eidConfig: zod_1.z
                    .object({
                    type: zod_1.z.enum(['EID_AL_FITR', 'EID_AL_ADHA']),
                    date: ymdSchema,
                    firstPrayerTime: time24hSchema,
                    secondPrayerTime: time24hSchema.optional(),
                })
                    .optional(),
            },
            annotations: writeAnnotations,
        }, async ({ hijriYear, hijriMonth, length, eidConfig }) => {
            try {
                await this.requireMasjid(PRIMARY_MASJID_ID);
                const existingOverride = await this.prisma.calendarOverride?.findUnique?.({
                    where: {
                        hijri_year_hijri_month: {
                            hijri_year: hijriYear,
                            hijri_month: hijriMonth,
                        },
                    },
                });
                const constructedEid = eidConfig
                    ? {
                        type: eidConfig.type,
                        date: eidConfig.date,
                        prayers: [
                            {
                                label: '1st Eid Prayer',
                                time: eidConfig.firstPrayerTime,
                            },
                            ...(eidConfig.secondPrayerTime
                                ? [
                                    {
                                        label: '2nd Eid Prayer',
                                        time: eidConfig.secondPrayerTime,
                                    },
                                ]
                                : []),
                        ],
                    }
                    : undefined;
                await this.calendarOverrideService.submitOverride({
                    hijriYear,
                    hijriMonth,
                    length,
                    ...(constructedEid ? { eidConfig: constructedEid } : {}),
                }, PRIMARY_MASJID_ID);
                await this.scheduleBuilder.invalidateCache(undefined, undefined, 0);
                await this.writeAuditLog(principal, {
                    masjidId: null,
                    action: 'CALENDAR_OVERRIDE_SUBMITTED',
                    resourceType: 'CalendarOverride',
                    resourceId: `${hijriYear}:${hijriMonth}`,
                    beforeJson: existingOverride
                        ? { length: existingOverride.length }
                        : undefined,
                    afterJson: {
                        hijriYear,
                        hijriMonth,
                        length,
                        ...(constructedEid ? { eidConfig: constructedEid } : {}),
                    },
                });
                const checkStart = (0, calendar_override_service_1.hijriToGregorian)(hijriYear, hijriMonth, 28);
                const checkEnd = addDaysYmd(checkStart, 4);
                const liveSchedule = await this.fetchLiveScheduleSlice(checkStart, checkEnd, PRIMARY_MASJID_ID);
                const eidVerification = constructedEid
                    ? (0, mcp_formatters_1.formatScheduleDay)(await this.scheduleService.getScheduleForDate(constructedEid.date, PRIMARY_MASJID_ID))
                    : undefined;
                return okResult({
                    saved: true,
                    hijriYear,
                    hijriMonth,
                    length,
                    liveSchedule,
                    ...(eidVerification ? { eidDaySchedule: eidVerification } : {}),
                });
            }
            catch (err) {
                return errorResult(err);
            }
        });
        server.registerTool('set_qiyam_config', {
            title: 'Set Ramadan Qiyam Time',
            description: 'Set Ramadan last-10-nights Qiyam start time for Masjid al-Hidayah (masjidId=1).',
            inputSchema: {
                start_time: time24hSchema.describe('Qiyam start time in 24-hour HH:mm format'),
                hijriYear: zod_1.z
                    .number()
                    .int()
                    .min(1400)
                    .max(1600)
                    .optional()
                    .describe('Hijri year (defaults to current Hijri year in Masjid al-Hidayah timezone)'),
            },
            annotations: writeAnnotations,
        }, async ({ start_time, hijriYear }) => {
            try {
                const masjid = await this.requireMasjid(PRIMARY_MASJID_ID);
                const targetYear = hijriYear ?? (0, hijri_utils_1.getHijriComponents)((0, dayjs_1.default)().tz(masjid.timezone)).year;
                const before = await this.qiyamConfigService.getForYear(targetYear, PRIMARY_MASJID_ID);
                await this.qiyamConfigService.upsert(targetYear, start_time, PRIMARY_MASJID_ID);
                await this.scheduleBuilder.invalidateCache(undefined, undefined, PRIMARY_MASJID_ID);
                await this.writeAuditLog(principal, {
                    masjidId: PRIMARY_MASJID_ID,
                    action: 'QIYAM_UPDATED',
                    resourceType: 'QiyamConfig',
                    resourceId: String(targetYear),
                    beforeJson: before ?? undefined,
                    afterJson: { hijriYear: targetYear, start_time },
                });
                const ramadan20 = (0, calendar_override_service_1.hijriToGregorian)(targetYear, 9, 20);
                const ramadan29 = (0, calendar_override_service_1.hijriToGregorian)(targetYear, 9, 29);
                const liveSchedule = await this.fetchLiveScheduleSlice(ramadan20, ramadan29, PRIMARY_MASJID_ID);
                return okResult({
                    saved: true,
                    masjidId: PRIMARY_MASJID_ID,
                    hijriYear: targetYear,
                    start_time,
                    start_time_12h: (0, mcp_formatters_1.formatTime12h)(start_time),
                    liveSchedule,
                });
            }
            catch (err) {
                return errorResult(err);
            }
        });
        server.registerTool('set_eid_prayers', {
            title: 'Set Eid Prayer Times',
            description: 'Set Eid al-Fitr or Eid al-Adha date and canonical 1st/2nd Eid Prayer times for Masjid al-Hidayah (masjidId=1).',
            inputSchema: {
                type: zod_1.z.enum(['EID_AL_FITR', 'EID_AL_ADHA']),
                hijriYear: zod_1.z.number().int().min(1400).max(1600),
                date: ymdSchema.describe('Eid date (YYYY-MM-DD)'),
                firstPrayerTime: time24hSchema.describe('1st Eid Prayer time (HH:mm)'),
                secondPrayerTime: time24hSchema
                    .optional()
                    .describe('Optional 2nd Eid Prayer time (HH:mm)'),
            },
            annotations: writeAnnotations,
        }, async ({ type, hijriYear, date, firstPrayerTime, secondPrayerTime }) => {
            try {
                await this.requireMasjid(PRIMARY_MASJID_ID);
                const existing = await this.prisma.specialPrayer?.findUnique?.({
                    where: {
                        masjidId_hijri_year_type: {
                            masjidId: PRIMARY_MASJID_ID,
                            hijri_year: hijriYear,
                            type,
                        },
                    },
                });
                const prayers = [
                    { label: '1st Eid Prayer', time: firstPrayerTime },
                    ...(secondPrayerTime
                        ? [{ label: '2nd Eid Prayer', time: secondPrayerTime }]
                        : []),
                ];
                await this.calendarOverrideService.upsertSpecialPrayer(type, hijriYear, date, prayers, PRIMARY_MASJID_ID);
                await this.scheduleBuilder.invalidateCache(undefined, undefined, PRIMARY_MASJID_ID);
                await this.writeAuditLog(principal, {
                    masjidId: PRIMARY_MASJID_ID,
                    action: 'EID_PRAYERS_UPDATED',
                    resourceType: 'SpecialPrayer',
                    resourceId: `${hijriYear}:${type}`,
                    beforeJson: existing
                        ? { date: existing.date, prayers: existing.prayers }
                        : undefined,
                    afterJson: { date, prayers },
                });
                const eidDay = await this.scheduleService.getScheduleForDate(date, PRIMARY_MASJID_ID);
                return okResult({
                    saved: true,
                    masjidId: PRIMARY_MASJID_ID,
                    type,
                    hijriYear,
                    date,
                    prayers: prayers.map((p) => ({
                        label: p.label,
                        time: p.time,
                        time12h: (0, mcp_formatters_1.formatTime12h)(p.time),
                    })),
                    liveScheduleDay: (0, mcp_formatters_1.formatScheduleDay)(eidDay),
                });
            }
            catch (err) {
                return errorResult(err);
            }
        });
        server.registerTool('create_or_update_override', {
            title: 'Create or Update Prayer Override',
            description: 'Create a new temporary prayer override (omit id) or update an existing override (provide id) for Masjid al-Hidayah (masjidId=1).',
            inputSchema: {
                id: zod_1.z
                    .number()
                    .int()
                    .min(1)
                    .optional()
                    .describe('Override ID to update; omit to create a new override'),
                prayer: prayerNameSchema.optional(),
                overrideType: zod_1.z.enum(['FIXED', 'OFFSET']).optional(),
                value: zod_1.z
                    .string()
                    .optional()
                    .describe('HH:mm (24h) for FIXED, or signed/unsigned integer minutes for OFFSET'),
                startDate: ymdSchema.optional(),
                endDate: ymdSchema.optional(),
            },
            annotations: writeAnnotations,
        }, async ({ id, prayer, overrideType, value, startDate, endDate }) => {
            try {
                await this.requireMasjid(PRIMARY_MASJID_ID);
                if (id === undefined) {
                    if (!prayer || !overrideType || !value || !startDate || !endDate) {
                        throw new Error('Creating an override requires prayer, overrideType, value, startDate, and endDate.');
                    }
                    this.validateOverrideFields(overrideType, value, startDate, endDate);
                    const created = await this.overrideService.createOverride({ prayer, overrideType, value, startDate, endDate }, PRIMARY_MASJID_ID);
                    await this.writeAuditLog(principal, {
                        masjidId: PRIMARY_MASJID_ID,
                        action: 'OVERRIDE_CREATED',
                        resourceType: 'Override',
                        resourceId: String(created.id),
                        afterJson: {
                            prayer: created.prayer,
                            overrideType: created.overrideType,
                            value: created.value,
                            startDate: ymdOf(created.startDate),
                            endDate: ymdOf(created.endDate),
                        },
                    });
                    const liveSchedule = await this.fetchLiveScheduleSlice(startDate, endDate, PRIMARY_MASJID_ID);
                    return okResult({
                        action: 'created',
                        override: {
                            id: created.id,
                            prayer: created.prayer,
                            overrideType: created.overrideType,
                            value: created.value,
                            ...(created.overrideType === 'FIXED'
                                ? { value12h: (0, mcp_formatters_1.formatTime12h)(created.value) }
                                : {}),
                            startDate: ymdOf(created.startDate),
                            endDate: ymdOf(created.endDate),
                        },
                        liveSchedule,
                    });
                }
                if (prayer === undefined &&
                    overrideType === undefined &&
                    value === undefined &&
                    startDate === undefined &&
                    endDate === undefined) {
                    throw new Error('Provide at least one field to update (prayer, overrideType, value, startDate, or endDate).');
                }
                const existing = await this.overrideService.getOverride(id, PRIMARY_MASJID_ID);
                const mergedType = overrideType ?? existing.overrideType;
                const mergedValue = value ?? existing.value;
                const mergedStart = startDate ?? ymdOf(existing.startDate);
                const mergedEnd = endDate ?? ymdOf(existing.endDate);
                this.validateOverrideFields(mergedType, mergedValue, mergedStart, mergedEnd);
                const updated = await this.overrideService.updateOverride(id, {
                    ...(prayer ? { prayer } : {}),
                    ...(overrideType ? { overrideType } : {}),
                    ...(value ? { value } : {}),
                    ...(startDate ? { startDate } : {}),
                    ...(endDate ? { endDate } : {}),
                }, PRIMARY_MASJID_ID);
                await this.writeAuditLog(principal, {
                    masjidId: PRIMARY_MASJID_ID,
                    action: 'OVERRIDE_UPDATED',
                    resourceType: 'Override',
                    resourceId: String(id),
                    beforeJson: existing,
                    afterJson: updated,
                });
                const liveSchedule = await this.fetchLiveScheduleSlice(mergedStart, mergedEnd, PRIMARY_MASJID_ID);
                return okResult({
                    action: 'updated',
                    override: {
                        id: updated.id,
                        prayer: updated.prayer,
                        overrideType: updated.overrideType,
                        value: updated.value,
                        ...(updated.overrideType === 'FIXED'
                            ? { value12h: (0, mcp_formatters_1.formatTime12h)(updated.value) }
                            : {}),
                        startDate: ymdOf(updated.startDate),
                        endDate: ymdOf(updated.endDate),
                    },
                    liveSchedule,
                });
            }
            catch (err) {
                return errorResult(err);
            }
        });
        server.registerTool('soft_delete_override', {
            title: 'Soft Delete Prayer Override',
            description: 'Cancel (soft-delete) a single active prayer override by ID for Masjid al-Hidayah (masjidId=1) and restore rule-computed times.',
            inputSchema: {
                id: zod_1.z.number().int().min(1).describe('Active override ID to cancel'),
            },
            annotations: writeAnnotations,
        }, async ({ id }) => {
            try {
                await this.requireMasjid(PRIMARY_MASJID_ID);
                const deleted = await this.overrideService.softDeleteOverride(id, PRIMARY_MASJID_ID);
                await this.writeAuditLog(principal, {
                    masjidId: PRIMARY_MASJID_ID,
                    action: 'OVERRIDE_DELETED',
                    resourceType: 'Override',
                    resourceId: String(id),
                    beforeJson: deleted,
                });
                const startDate = ymdOf(deleted.startDate);
                const endDate = ymdOf(deleted.endDate);
                const liveSchedule = await this.fetchLiveScheduleSlice(startDate, endDate, PRIMARY_MASJID_ID);
                return okResult({
                    deleted: true,
                    overrideId: id,
                    prayer: deleted.prayer,
                    startDate,
                    endDate,
                    liveSchedule,
                });
            }
            catch (err) {
                return errorResult(err);
            }
        });
    }
    registerPrompts(server) {
        server.registerPrompt('this-weeks-schedule', {
            title: "This Week's Schedule (Fri\u2013Thu)",
            description: 'Show this Friday\u2013Thursday Azan & Iqama times',
        }, () => ({
            messages: [
                {
                    role: 'user',
                    content: {
                        type: 'text',
                        text: 'Check today in Masjid al-Hidayah (get_hijri_status) and fetch this Friday\u2013Thursday schedule using get_schedule. Present the 7-day Azan and Iqama schedule in a clean Markdown table with 12-hour times.',
                    },
                },
            ],
        }));
        server.registerPrompt('update-iqama-times', {
            title: 'Update Iqama Times',
            description: 'Guided Iqama rule change with preview table & confirmation',
        }, () => ({
            messages: [
                {
                    role: 'user',
                    content: {
                        type: 'text',
                        text: 'Help me update the Iqama rules for Masjid al-Hidayah. First call get_iqama_rules and get_iqama_rules_catalog to inspect the current active rules, ask what change I want, run preview_iqama_rules, show a clear Proposed Change Markdown table with 12-hour times and plain-English warnings, and wait for my explicit "Yes" / "Confirm" before saving.',
                    },
                },
            ],
        }));
        server.registerPrompt('temporary-override', {
            title: 'Temporary Prayer Override',
            description: 'Set or cancel a temporary prayer time override',
        }, () => ({
            messages: [
                {
                    role: 'user',
                    content: {
                        type: 'text',
                        text: 'Help me set or cancel a temporary prayer override for Masjid al-Hidayah. First call list_overrides and get_schedule for the relevant dates, show a Proposed Change Markdown table with 12-hour times, and wait for my explicit "Yes" / "Confirm" before calling create_or_update_override or soft_delete_override.',
                    },
                },
            ],
        }));
        server.registerPrompt('moon-sighting-and-eid', {
            title: 'Moon Sighting, Qiyam & Eid Setup',
            description: 'Guided Hijri month-end moon sighting, Ramadan Qiyam, or Eid prayer setup',
        }, () => ({
            messages: [
                {
                    role: 'user',
                    content: {
                        type: 'text',
                        text: 'Help me review or update the Hijri moon-sighting month length, Ramadan Qiyam time, or Eid prayers for Masjid al-Hidayah. First call get_hijri_status, get_qiyam_config, and get_eid_prayers, present the current status in a Markdown table with 12-hour times, show a Proposed Change table for any requested update, and wait for my explicit "Yes" / "Confirm" before saving.',
                    },
                },
            ],
        }));
    }
    registerPartnerReadTools(server, principal) {
        const targetMasjidId = principal.masjidId;
        const readAnnotations = { readOnlyHint: true, openWorldHint: false };
        const perms = principal.permissions;
        server.registerTool('get_masjid_profile', {
            title: 'Get Masjid Profile',
            description: 'View your masjid profile (name, address, coordinates, timezone, theme color, status).',
            inputSchema: {},
            annotations: readAnnotations,
        }, async () => {
            try {
                const masjid = await this.requireMasjidFull(targetMasjidId);
                return okResult({
                    id: masjid.id,
                    slug: masjid.slug,
                    name: masjid.name,
                    address: masjid.address,
                    latitude: masjid.latitude,
                    longitude: masjid.longitude,
                    timezone: masjid.timezone,
                    themeColor: masjid.themeColor,
                    status: masjid.status,
                    isActive: masjid.isActive,
                });
            }
            catch (err) {
                return errorResult(err);
            }
        });
        server.registerTool('get_schedule', {
            title: 'Get Prayer Schedule',
            description: 'Get computed Azan and Iqama schedule for a single date or date range (max 366 days).',
            inputSchema: {
                date: ymdSchema.optional().describe('Single date (YYYY-MM-DD)'),
                start_date: ymdSchema
                    .optional()
                    .describe('Range start date (YYYY-MM-DD)'),
                end_date: ymdSchema
                    .optional()
                    .describe('Range end date (YYYY-MM-DD, inclusive)'),
            },
            annotations: readAnnotations,
        }, async ({ date, start_date, end_date }) => {
            try {
                const masjid = await this.requireMasjid(targetMasjidId);
                if (date && (start_date || end_date)) {
                    throw new Error("Cannot use 'date' together with 'start_date' or 'end_date'.");
                }
                if ((start_date && !end_date) || (!start_date && end_date)) {
                    throw new Error("'start_date' and 'end_date' must be provided together.");
                }
                if (!date && !start_date && !end_date) {
                    throw new Error("Provide either 'date' or both 'start_date' and 'end_date'.");
                }
                if (start_date && end_date) {
                    if (start_date > end_date) {
                        throw new Error("'start_date' must not be after 'end_date'.");
                    }
                    const rangeDays = (0, dayjs_1.default)(end_date).diff((0, dayjs_1.default)(start_date), 'day') + 1;
                    if (rangeDays > MAX_RANGE_DAYS) {
                        throw new Error(`Date range must not exceed ${MAX_RANGE_DAYS} days (requested ${rangeDays}).`);
                    }
                    const schedules = await this.scheduleService.getScheduleForRange(start_date, end_date, targetMasjidId);
                    return okResult({
                        masjid: {
                            id: masjid.id,
                            name: masjid.name,
                            timezone: masjid.timezone,
                        },
                        days: schedules.map(mcp_formatters_1.formatScheduleDay),
                    });
                }
                const schedule = await this.scheduleService.getScheduleForDate(date, targetMasjidId);
                return okResult({
                    masjid: {
                        id: masjid.id,
                        name: masjid.name,
                        timezone: masjid.timezone,
                    },
                    day: (0, mcp_formatters_1.formatScheduleDay)(schedule),
                });
            }
            catch (err) {
                return errorResult(err);
            }
        });
        server.registerTool('get_iqama_rules', {
            title: 'Get Iqama Rules',
            description: 'View active, latest, and upcoming Iqama rule versions and history summary.',
            inputSchema: {
                versionId: zod_1.z
                    .number()
                    .int()
                    .min(1)
                    .optional()
                    .describe('Optional specific historical version ID to inspect its full rules'),
            },
            annotations: readAnnotations,
        }, async ({ versionId }) => {
            try {
                const config = await this.iqamaRulesService.getConfig(targetMasjidId);
                let requestedVersion;
                if (versionId !== undefined) {
                    const match = config.versions.find((v) => v.id === versionId);
                    if (!match) {
                        throw new Error(`IqamaRuleVersion #${versionId} not found for masjid #${targetMasjidId}.`);
                    }
                    requestedVersion = {
                        id: match.id,
                        effectiveFrom: match.effectiveFrom,
                        createdAt: match.createdAt,
                        createdBy: match.createdBy,
                        reason: match.reason,
                        rules: JSON.parse(match.settings),
                    };
                }
                return okResult({
                    mode: config.mode,
                    currentRevision: config.currentRevision,
                    today: config.today,
                    timezone: config.timezone,
                    defaultEffectiveFrom: config.defaultEffectiveFrom,
                    effective: config.effective,
                    latest: config.latest,
                    upcoming: config.upcoming,
                    versions: config.versions.map((v) => ({
                        id: v.id,
                        effectiveFrom: v.effectiveFrom,
                        createdAt: v.createdAt,
                        createdBy: v.createdBy,
                        reason: v.reason,
                    })),
                    ...(requestedVersion ? { requestedVersion } : {}),
                });
            }
            catch (err) {
                return errorResult(err);
            }
        });
        server.registerTool('get_iqama_rules_catalog', {
            title: 'Get Iqama Rules Catalog',
            description: 'Discover valid Iqama rule types, fields, allowed numeric ranges, and fixed guardrails.',
            inputSchema: {},
            annotations: readAnnotations,
        }, async () => {
            try {
                return okResult(this.iqamaRulesService.getCatalog());
            }
            catch (err) {
                return errorResult(err);
            }
        });
        if (perms.includes('masjid:iqama:write')) {
            server.registerTool('preview_iqama_rules', {
                title: 'Preview Iqama Rules',
                description: 'Dry-run a proposed RuleSet against the live schedule and obtain a single-use preview token and 14-day comparison.',
                inputSchema: {
                    rules: ruleSetSchema.describe('Complete RuleSet for all 5 prayers'),
                    effectiveFrom: ymdSchema
                        .optional()
                        .describe('Optional effective start date (YYYY-MM-DD)'),
                },
                annotations: readAnnotations,
            }, async ({ rules, effectiveFrom }) => {
                try {
                    const preview = await this.iqamaRulesService.preview({
                        settings: JSON.stringify(rules),
                        effectiveFrom,
                    }, targetMasjidId);
                    return okResult({
                        previewId: preview.previewId,
                        currentRevision: preview.currentRevision,
                        effectiveFrom: preview.effectiveFrom,
                        warnings: preview.warnings,
                        conflicts: (0, mcp_formatters_1.formatPreviewConflicts)(preview.conflicts),
                        summary: preview.summary,
                        days: (0, mcp_formatters_1.formatPreviewDays)(preview.days),
                    });
                }
                catch (err) {
                    return errorResult(err);
                }
            });
        }
        server.registerTool('get_hijri_status', {
            title: 'Get Hijri Calendar Status',
            description: 'Get current Gregorian and Hijri date in the masjid timezone and any active moon-sighting override (read-only; moon-sighting is platform-managed).',
            inputSchema: {},
            annotations: readAnnotations,
        }, async () => {
            try {
                const masjid = await this.requireMasjid(targetMasjidId);
                const status = await this.calendarOverrideService.getStatus(masjid.timezone);
                return okResult({
                    masjid: {
                        id: masjid.id,
                        name: masjid.name,
                        timezone: masjid.timezone,
                    },
                    gregorianDate: status.gregorianDate,
                    hijriYear: status.hijriYear,
                    hijriMonth: status.hijriMonth,
                    hijriDay: status.hijriDay,
                    hasOverride: status.hasOverride,
                    overrideLength: status.overrideLength,
                });
            }
            catch (err) {
                return errorResult(err);
            }
        });
        server.registerTool('get_eid_prayers', {
            title: 'Get Eid Prayers',
            description: 'Get configured Eid al-Fitr and Eid al-Adha dates and times.',
            inputSchema: {},
            annotations: readAnnotations,
        }, async () => {
            try {
                const masjid = await this.requireMasjid(targetMasjidId);
                const today = (0, dayjs_1.default)().tz(masjid.timezone).format('YYYY-MM-DD');
                const records = await this.calendarOverrideService.getEidPrayers(today, true, targetMasjidId, masjid.timezone);
                return okResult({
                    masjid: {
                        id: masjid.id,
                        name: masjid.name,
                        timezone: masjid.timezone,
                    },
                    today,
                    eidPrayers: records.map((r) => ({
                        type: r.type,
                        date: r.date,
                        source: r.source,
                        prayers: r.prayers.map((p) => ({
                            label: p.label,
                            time: p.time,
                            time12h: (0, mcp_formatters_1.formatTime12h)(p.time),
                        })),
                    })),
                });
            }
            catch (err) {
                return errorResult(err);
            }
        });
        server.registerTool('get_qiyam_config', {
            title: 'Get Ramadan Qiyam Config',
            description: 'View Ramadan Qiyam start time (defaults to current Hijri year).',
            inputSchema: {
                hijriYear: zod_1.z
                    .number()
                    .int()
                    .min(1400)
                    .max(1600)
                    .optional()
                    .describe('Hijri year (defaults to current Hijri year)'),
            },
            annotations: readAnnotations,
        }, async ({ hijriYear }) => {
            try {
                const masjid = await this.requireMasjid(targetMasjidId);
                const targetYear = hijriYear ?? (0, hijri_utils_1.getHijriComponents)((0, dayjs_1.default)().tz(masjid.timezone)).year;
                const config = await this.qiyamConfigService.getForYear(targetYear, targetMasjidId);
                return okResult({
                    masjid: {
                        id: masjid.id,
                        name: masjid.name,
                        timezone: masjid.timezone,
                    },
                    hijriYear: targetYear,
                    configured: config !== null,
                    qiyam: config
                        ? {
                            hijriYear: config.hijri_year,
                            start_time: config.start_time,
                            start_time_12h: (0, mcp_formatters_1.formatTime12h)(config.start_time),
                        }
                        : null,
                });
            }
            catch (err) {
                return errorResult(err);
            }
        });
        server.registerTool('list_overrides', {
            title: 'List Active Prayer Overrides',
            description: 'List all active prayer overrides for your masjid.',
            inputSchema: {},
            annotations: readAnnotations,
        }, async () => {
            try {
                const masjid = await this.requireMasjid(targetMasjidId);
                const overrides = await this.overrideService.listOverrides(targetMasjidId);
                return okResult({
                    masjid: {
                        id: masjid.id,
                        name: masjid.name,
                        timezone: masjid.timezone,
                    },
                    overrides: overrides.map((o) => ({
                        id: o.id,
                        prayer: o.prayer,
                        overrideType: o.overrideType,
                        value: o.value,
                        ...(o.overrideType === 'FIXED'
                            ? { value12h: (0, mcp_formatters_1.formatTime12h)(o.value) }
                            : {}),
                        startDate: ymdOf(o.startDate),
                        endDate: ymdOf(o.endDate),
                        createdAt: o.createdAt,
                        updatedAt: o.updatedAt,
                    })),
                });
            }
            catch (err) {
                return errorResult(err);
            }
        });
    }
    registerPartnerWriteTools(server, principal) {
        const targetMasjidId = principal.masjidId;
        const writeAnnotations = {
            readOnlyHint: false,
            destructiveHint: true,
            openWorldHint: false,
        };
        const perms = principal.permissions;
        if (perms.includes('masjid:profile:write')) {
            server.registerTool('update_masjid_profile', {
                title: 'Update Masjid Profile',
                description: 'Update masjid name, address, coordinates, timezone, or theme color. Requires at least one field.',
                inputSchema: {
                    name: zod_1.z
                        .string()
                        .trim()
                        .min(1)
                        .max(120)
                        .optional()
                        .describe('Masjid display name (max 120 chars)'),
                    address: zod_1.z
                        .string()
                        .max(300)
                        .optional()
                        .describe('Street address (max 300 chars)'),
                    latitude: zod_1.z
                        .number()
                        .min(-90)
                        .max(90)
                        .optional()
                        .describe('Latitude (-90 to 90)'),
                    longitude: zod_1.z
                        .number()
                        .min(-180)
                        .max(180)
                        .optional()
                        .describe('Longitude (-180 to 180)'),
                    timezone: zod_1.z
                        .string()
                        .optional()
                        .describe('IANA timezone string (e.g., America/Vancouver)'),
                    themeColor: zod_1.z
                        .string()
                        .regex(THEME_COLOR_RE, 'Must be a 6-digit hex color (#RRGGBB)')
                        .optional()
                        .describe('Brand hex color (#RRGGBB)'),
                },
                annotations: writeAnnotations,
            }, async ({ name, address, latitude, longitude, timezone, themeColor, }) => {
                try {
                    if (name === undefined &&
                        address === undefined &&
                        latitude === undefined &&
                        longitude === undefined &&
                        timezone === undefined &&
                        themeColor === undefined) {
                        throw new Error('Provide at least one field to update.');
                    }
                    if (timezone !== undefined && !isValidIanaTimezone(timezone)) {
                        throw new Error(`Invalid IANA timezone: "${timezone}". Example: America/Vancouver`);
                    }
                    const before = await this.requireMasjidFull(targetMasjidId);
                    const updateData = {};
                    if (name !== undefined)
                        updateData.name = name;
                    if (address !== undefined)
                        updateData.address = address;
                    if (latitude !== undefined)
                        updateData.latitude = latitude;
                    if (longitude !== undefined)
                        updateData.longitude = longitude;
                    if (timezone !== undefined)
                        updateData.timezone = timezone;
                    if (themeColor !== undefined)
                        updateData.themeColor = themeColor;
                    const updated = await this.prisma.masjid.update({
                        where: { id: targetMasjidId },
                        data: updateData,
                        select: {
                            id: true,
                            slug: true,
                            name: true,
                            address: true,
                            latitude: true,
                            longitude: true,
                            timezone: true,
                            themeColor: true,
                            status: true,
                            isActive: true,
                        },
                    });
                    await this.scheduleBuilder.invalidateCache(undefined, undefined, targetMasjidId);
                    await this.writeAuditLog(principal, {
                        masjidId: targetMasjidId,
                        action: 'MASJID_LOCATION_UPDATED',
                        resourceType: 'Masjid',
                        resourceId: String(targetMasjidId),
                        beforeJson: {
                            name: before.name,
                            address: before.address,
                            latitude: before.latitude,
                            longitude: before.longitude,
                            timezone: before.timezone,
                            themeColor: before.themeColor,
                        },
                        afterJson: updateData,
                    });
                    const today = (0, dayjs_1.default)()
                        .tz(updated.timezone ?? principal.masjidTimezone)
                        .format('YYYY-MM-DD');
                    const liveSchedule = await this.fetchLiveScheduleSlice(today, addDaysYmd(today, 2), targetMasjidId);
                    return okResult({
                        saved: true,
                        profile: {
                            id: updated.id,
                            slug: updated.slug,
                            name: updated.name,
                            address: updated.address,
                            latitude: updated.latitude,
                            longitude: updated.longitude,
                            timezone: updated.timezone,
                            themeColor: updated.themeColor,
                            status: updated.status,
                            isActive: updated.isActive,
                        },
                        liveSchedule,
                    });
                }
                catch (err) {
                    return errorResult(err);
                }
            });
        }
        if (perms.includes('masjid:iqama:write')) {
            server.registerTool('save_iqama_rules_version', {
                title: 'Save Iqama Rules Version',
                description: 'Append a new effective-dated Iqama rule version using a previewId from preview_iqama_rules.',
                inputSchema: {
                    rules: ruleSetSchema.describe('Exact RuleSet passed to preview'),
                    previewId: zod_1.z
                        .string()
                        .min(1)
                        .describe('Single-use previewId from preview_iqama_rules'),
                    expectedRevision: zod_1.z
                        .number()
                        .int()
                        .min(0)
                        .describe('currentRevision from preview_iqama_rules'),
                    effectiveFrom: ymdSchema
                        .optional()
                        .describe('Effective date (YYYY-MM-DD), matching the preview'),
                    reason: zod_1.z
                        .string()
                        .max(500)
                        .optional()
                        .describe('Short reason for the rule change'),
                    acknowledgeConflicts: zod_1.z
                        .boolean()
                        .optional()
                        .describe('Required true when Fajr sunrise conflicts exist'),
                    allowFarFutureEffectiveFrom: zod_1.z
                        .boolean()
                        .optional()
                        .describe('Required true when effectiveFrom is more than 60 days in the future'),
                },
                annotations: writeAnnotations,
            }, async ({ rules, previewId, expectedRevision, effectiveFrom, reason, acknowledgeConflicts, allowFarFutureEffectiveFrom, }) => {
                try {
                    const masjid = await this.requireMasjid(targetMasjidId);
                    const today = (0, dayjs_1.default)().tz(masjid.timezone).format('YYYY-MM-DD');
                    if (effectiveFrom &&
                        (0, dayjs_1.default)(effectiveFrom).diff((0, dayjs_1.default)(today), 'day') >
                            FAR_FUTURE_EFFECTIVE_FROM_DAYS &&
                        !allowFarFutureEffectiveFrom) {
                        throw new Error(`effectiveFrom (${effectiveFrom}) is more than ${FAR_FUTURE_EFFECTIVE_FROM_DAYS} days ahead. Pass allowFarFutureEffectiveFrom: true to proceed.`);
                    }
                    const createdBy = `mcp:${principal.email}`;
                    const version = await this.iqamaRulesService.createVersion({
                        settings: JSON.stringify(rules),
                        previewId,
                        expectedRevision,
                        effectiveFrom,
                        reason,
                        acknowledgeConflicts,
                    }, createdBy, targetMasjidId);
                    await this.writeAuditLog(principal, {
                        masjidId: targetMasjidId,
                        action: 'IQAMA_RULE_VERSION_CREATED',
                        resourceType: 'IqamaRuleVersion',
                        resourceId: String(version.id),
                        afterJson: {
                            effectiveFrom: version.effectiveFrom,
                            reason: version.reason,
                            createdBy,
                        },
                    });
                    const liveSchedule = await this.fetchLiveScheduleSlice(version.effectiveFrom, addDaysYmd(version.effectiveFrom, 6), targetMasjidId);
                    return okResult({
                        saved: true,
                        masjidId: targetMasjidId,
                        version: {
                            id: version.id,
                            effectiveFrom: version.effectiveFrom,
                            reason: version.reason,
                            createdBy: version.createdBy,
                        },
                        liveSchedule,
                    });
                }
                catch (err) {
                    return errorResult(err);
                }
            });
        }
        if (perms.includes('masjid:overrides:write')) {
            server.registerTool('create_or_update_override', {
                title: 'Create or Update Prayer Override',
                description: 'Create a new temporary prayer override (omit id) or update an existing one (provide id).',
                inputSchema: {
                    id: zod_1.z
                        .number()
                        .int()
                        .min(1)
                        .optional()
                        .describe('Override ID to update; omit to create a new override'),
                    prayer: prayerNameSchema.optional(),
                    overrideType: zod_1.z.enum(['FIXED', 'OFFSET']).optional(),
                    value: zod_1.z
                        .string()
                        .optional()
                        .describe('HH:mm (24h) for FIXED, or signed/unsigned integer minutes for OFFSET'),
                    startDate: ymdSchema.optional(),
                    endDate: ymdSchema.optional(),
                },
                annotations: writeAnnotations,
            }, async ({ id, prayer, overrideType, value, startDate, endDate }) => {
                try {
                    if (id === undefined) {
                        if (!prayer ||
                            !overrideType ||
                            !value ||
                            !startDate ||
                            !endDate) {
                            throw new Error('Creating an override requires prayer, overrideType, value, startDate, and endDate.');
                        }
                        this.validateOverrideFields(overrideType, value, startDate, endDate);
                        const created = await this.overrideService.createOverride({ prayer, overrideType, value, startDate, endDate }, targetMasjidId);
                        await this.writeAuditLog(principal, {
                            masjidId: targetMasjidId,
                            action: 'OVERRIDE_CREATED',
                            resourceType: 'Override',
                            resourceId: String(created.id),
                            afterJson: {
                                prayer: created.prayer,
                                overrideType: created.overrideType,
                                value: created.value,
                                startDate: ymdOf(created.startDate),
                                endDate: ymdOf(created.endDate),
                            },
                        });
                        const liveSchedule = await this.fetchLiveScheduleSlice(startDate, endDate, targetMasjidId);
                        return okResult({
                            action: 'created',
                            override: {
                                id: created.id,
                                prayer: created.prayer,
                                overrideType: created.overrideType,
                                value: created.value,
                                ...(created.overrideType === 'FIXED'
                                    ? { value12h: (0, mcp_formatters_1.formatTime12h)(created.value) }
                                    : {}),
                                startDate: ymdOf(created.startDate),
                                endDate: ymdOf(created.endDate),
                            },
                            liveSchedule,
                        });
                    }
                    if (prayer === undefined &&
                        overrideType === undefined &&
                        value === undefined &&
                        startDate === undefined &&
                        endDate === undefined) {
                        throw new Error('Provide at least one field to update (prayer, overrideType, value, startDate, or endDate).');
                    }
                    const existing = await this.overrideService.getOverride(id, targetMasjidId);
                    const mergedType = overrideType ?? existing.overrideType;
                    const mergedValue = value ?? existing.value;
                    const mergedStart = startDate ?? ymdOf(existing.startDate);
                    const mergedEnd = endDate ?? ymdOf(existing.endDate);
                    this.validateOverrideFields(mergedType, mergedValue, mergedStart, mergedEnd);
                    const updated = await this.overrideService.updateOverride(id, {
                        ...(prayer ? { prayer } : {}),
                        ...(overrideType ? { overrideType } : {}),
                        ...(value ? { value } : {}),
                        ...(startDate ? { startDate } : {}),
                        ...(endDate ? { endDate } : {}),
                    }, targetMasjidId);
                    await this.writeAuditLog(principal, {
                        masjidId: targetMasjidId,
                        action: 'OVERRIDE_UPDATED',
                        resourceType: 'Override',
                        resourceId: String(id),
                        beforeJson: existing,
                        afterJson: updated,
                    });
                    const liveSchedule = await this.fetchLiveScheduleSlice(mergedStart, mergedEnd, targetMasjidId);
                    return okResult({
                        action: 'updated',
                        override: {
                            id: updated.id,
                            prayer: updated.prayer,
                            overrideType: updated.overrideType,
                            value: updated.value,
                            ...(updated.overrideType === 'FIXED'
                                ? { value12h: (0, mcp_formatters_1.formatTime12h)(updated.value) }
                                : {}),
                            startDate: ymdOf(updated.startDate),
                            endDate: ymdOf(updated.endDate),
                        },
                        liveSchedule,
                    });
                }
                catch (err) {
                    return errorResult(err);
                }
            });
            server.registerTool('soft_delete_override', {
                title: 'Soft Delete Prayer Override',
                description: 'Cancel (soft-delete) a single active prayer override by ID and restore rule-computed times.',
                inputSchema: {
                    id: zod_1.z
                        .number()
                        .int()
                        .min(1)
                        .describe('Active override ID to cancel'),
                },
                annotations: writeAnnotations,
            }, async ({ id }) => {
                try {
                    const deleted = await this.overrideService.softDeleteOverride(id, targetMasjidId);
                    await this.writeAuditLog(principal, {
                        masjidId: targetMasjidId,
                        action: 'OVERRIDE_DELETED',
                        resourceType: 'Override',
                        resourceId: String(id),
                        beforeJson: deleted,
                    });
                    const startDate = ymdOf(deleted.startDate);
                    const endDate = ymdOf(deleted.endDate);
                    const liveSchedule = await this.fetchLiveScheduleSlice(startDate, endDate, targetMasjidId);
                    return okResult({
                        deleted: true,
                        overrideId: id,
                        prayer: deleted.prayer,
                        startDate,
                        endDate,
                        liveSchedule,
                    });
                }
                catch (err) {
                    return errorResult(err);
                }
            });
            server.registerTool('set_qiyam_config', {
                title: 'Set Ramadan Qiyam Time',
                description: 'Set Ramadan last-10-nights Qiyam start time for your masjid.',
                inputSchema: {
                    start_time: time24hSchema.describe('Qiyam start time in 24-hour HH:mm format'),
                    hijriYear: zod_1.z
                        .number()
                        .int()
                        .min(1400)
                        .max(1600)
                        .optional()
                        .describe('Hijri year (defaults to current Hijri year)'),
                },
                annotations: writeAnnotations,
            }, async ({ start_time, hijriYear }) => {
                try {
                    const masjid = await this.requireMasjid(targetMasjidId);
                    const targetYear = hijriYear ?? (0, hijri_utils_1.getHijriComponents)((0, dayjs_1.default)().tz(masjid.timezone)).year;
                    const before = await this.qiyamConfigService.getForYear(targetYear, targetMasjidId);
                    await this.qiyamConfigService.upsert(targetYear, start_time, targetMasjidId);
                    await this.scheduleBuilder.invalidateCache(undefined, undefined, targetMasjidId);
                    await this.writeAuditLog(principal, {
                        masjidId: targetMasjidId,
                        action: 'QIYAM_UPDATED',
                        resourceType: 'QiyamConfig',
                        resourceId: String(targetYear),
                        beforeJson: before ?? undefined,
                        afterJson: { hijriYear: targetYear, start_time },
                    });
                    const ramadan20 = (0, calendar_override_service_1.hijriToGregorian)(targetYear, 9, 20);
                    const ramadan29 = (0, calendar_override_service_1.hijriToGregorian)(targetYear, 9, 29);
                    const liveSchedule = await this.fetchLiveScheduleSlice(ramadan20, ramadan29, targetMasjidId);
                    return okResult({
                        saved: true,
                        masjidId: targetMasjidId,
                        hijriYear: targetYear,
                        start_time,
                        start_time_12h: (0, mcp_formatters_1.formatTime12h)(start_time),
                        liveSchedule,
                    });
                }
                catch (err) {
                    return errorResult(err);
                }
            });
            server.registerTool('set_eid_prayers', {
                title: 'Set Eid Prayer Times',
                description: 'Set Eid al-Fitr or Eid al-Adha date and canonical 1st/2nd Eid Prayer times for your masjid.',
                inputSchema: {
                    type: zod_1.z.enum(['EID_AL_FITR', 'EID_AL_ADHA']),
                    hijriYear: zod_1.z.number().int().min(1400).max(1600),
                    date: ymdSchema.describe('Eid date (YYYY-MM-DD)'),
                    firstPrayerTime: time24hSchema.describe('1st Eid Prayer time (HH:mm)'),
                    secondPrayerTime: time24hSchema
                        .optional()
                        .describe('Optional 2nd Eid Prayer time (HH:mm)'),
                },
                annotations: writeAnnotations,
            }, async ({ type, hijriYear, date, firstPrayerTime, secondPrayerTime, }) => {
                try {
                    const existing = await this.prisma.specialPrayer?.findUnique?.({
                        where: {
                            masjidId_hijri_year_type: {
                                masjidId: targetMasjidId,
                                hijri_year: hijriYear,
                                type,
                            },
                        },
                    });
                    const prayers = [
                        { label: '1st Eid Prayer', time: firstPrayerTime },
                        ...(secondPrayerTime
                            ? [{ label: '2nd Eid Prayer', time: secondPrayerTime }]
                            : []),
                    ];
                    await this.calendarOverrideService.upsertSpecialPrayer(type, hijriYear, date, prayers, targetMasjidId);
                    await this.scheduleBuilder.invalidateCache(undefined, undefined, targetMasjidId);
                    await this.writeAuditLog(principal, {
                        masjidId: targetMasjidId,
                        action: 'EID_PRAYERS_UPDATED',
                        resourceType: 'SpecialPrayer',
                        resourceId: `${hijriYear}:${type}`,
                        beforeJson: existing
                            ? { date: existing.date, prayers: existing.prayers }
                            : undefined,
                        afterJson: { date, prayers },
                    });
                    const eidDay = await this.scheduleService.getScheduleForDate(date, targetMasjidId);
                    return okResult({
                        saved: true,
                        masjidId: targetMasjidId,
                        type,
                        hijriYear,
                        date,
                        prayers: prayers.map((p) => ({
                            label: p.label,
                            time: p.time,
                            time12h: (0, mcp_formatters_1.formatTime12h)(p.time),
                        })),
                        liveScheduleDay: (0, mcp_formatters_1.formatScheduleDay)(eidDay),
                    });
                }
                catch (err) {
                    return errorResult(err);
                }
            });
        }
    }
    registerPartnerPrompts(server, principal) {
        const masjidName = principal.masjidName;
        const perms = principal.permissions;
        server.registerPrompt('this-weeks-schedule', {
            title: "This Week's Schedule (Fri\u2013Thu)",
            description: 'Show this Friday\u2013Thursday Azan & Iqama times',
        }, () => ({
            messages: [
                {
                    role: 'user',
                    content: {
                        type: 'text',
                        text: `Check today in ${masjidName} (get_hijri_status) and fetch this Friday\u2013Thursday schedule using get_schedule. Present the 7-day Azan and Iqama schedule in a clean Markdown table with 12-hour times.`,
                    },
                },
            ],
        }));
        if (perms.includes('masjid:iqama:write')) {
            server.registerPrompt('update-iqama-times', {
                title: 'Update Iqama Times',
                description: 'Guided Iqama rule change with preview table & confirmation',
            }, () => ({
                messages: [
                    {
                        role: 'user',
                        content: {
                            type: 'text',
                            text: `Help me update the Iqama rules for ${masjidName}. First call get_iqama_rules and get_iqama_rules_catalog to inspect the current active rules, ask what change I want, run preview_iqama_rules, show a clear Proposed Change Markdown table with 12-hour times and plain-English warnings, and wait for my explicit "Yes" / "Confirm" before saving.`,
                        },
                    },
                ],
            }));
        }
        if (perms.includes('masjid:overrides:write')) {
            server.registerPrompt('temporary-override', {
                title: 'Temporary Prayer Override',
                description: 'Set or cancel a temporary prayer time override',
            }, () => ({
                messages: [
                    {
                        role: 'user',
                        content: {
                            type: 'text',
                            text: `Help me set or cancel a temporary prayer override for ${masjidName}. First call list_overrides and get_schedule for the relevant dates, show a Proposed Change Markdown table with 12-hour times, and wait for my explicit "Yes" / "Confirm" before calling create_or_update_override or soft_delete_override.`,
                        },
                    },
                ],
            }));
            server.registerPrompt('eid-and-qiyam', {
                title: 'Eid & Qiyam Setup',
                description: 'Guided Eid prayer and Ramadan Qiyam setup (no moon-sighting)',
            }, () => ({
                messages: [
                    {
                        role: 'user',
                        content: {
                            type: 'text',
                            text: `Help me review or update Ramadan Qiyam time or Eid prayers for ${masjidName}. First call get_qiyam_config and get_eid_prayers, present the current status in a Markdown table with 12-hour times, show a Proposed Change table for any requested update, and wait for my explicit "Yes" / "Confirm" before saving. Note: moon-sighting overrides are platform-managed and cannot be changed here.`,
                        },
                    },
                ],
            }));
        }
        if (perms.includes('masjid:profile:write')) {
            server.registerPrompt('update-masjid-profile', {
                title: 'Update Masjid Profile',
                description: 'Guided masjid name, address, coordinates, timezone, or theme color update',
            }, () => ({
                messages: [
                    {
                        role: 'user',
                        content: {
                            type: 'text',
                            text: `Help me review or update the profile for ${masjidName}. First call get_masjid_profile to show the current settings, ask what I want to change, show a Proposed Change table, and wait for my explicit "Yes" / "Confirm" before calling update_masjid_profile.`,
                        },
                    },
                ],
            }));
        }
    }
};
exports.McpToolsService = McpToolsService;
exports.McpToolsService = McpToolsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService, platform_service_1.PlatformService, schedule_service_1.ScheduleService, schedule_builder_service_1.ScheduleBuilderService, iqama_rules_service_1.IqamaRulesService, calendar_override_service_1.CalendarOverrideService, qiyam_config_service_1.QiyamConfigService, override_service_1.OverrideService])
], McpToolsService);
//# sourceMappingURL=mcp-tools.service.js.map