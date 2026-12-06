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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
var ScheduleBuilderService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ScheduleBuilderService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const cache_manager_1 = require("@nestjs/cache-manager");
const dayjs_1 = __importDefault(require("../dayjs"));
const adhan_adapter_1 = require("../adhan/adhan.adapter");
const override_service_1 = require("../override/override.service");
const prisma_service_1 = require("../prisma/prisma.service");
const qiyam_config_service_1 = require("../hijri-calendar/qiyam-config.service");
const hijri_utils_1 = require("../hijri-calendar/hijri-utils");
const calendar_override_service_1 = require("../hijri-calendar/calendar-override.service");
const is_dst_1 = require("./is-dst");
const time_utils_1 = require("../rules/time-utils");
const iqama_guardrail_1 = require("../rules/iqama-guardrail");
const iqama_rules_resolver_1 = require("../iqama-rules/iqama-rules.resolver");
const iqama_rules_evaluator_1 = require("../iqama-rules/iqama-rules.evaluator");
const iqama_rules_types_1 = require("../iqama-rules/iqama-rules.types");
const adhan_config_resolver_1 = require("../adhan-config/adhan-config.resolver");
const HIJRI_MONTH_NAMES = [
    'Muharram',
    'Safar',
    "Rabi' al-Awwal",
    "Rabi' al-Thani",
    'Jumada al-Ula',
    'Jumada al-Akhirah',
    'Rajab',
    "Sha'ban",
    'Ramadan',
    'Shawwal',
    'Dhu al-Qidah',
    'Dhu al-Hijjah',
];
function resolveEffectiveHijri(dateStr, dateDayjs, overrides) {
    const astro = (0, hijri_utils_1.getHijriComponents)(dateDayjs);
    if (overrides.size === 0) {
        return { ...astro, label: (0, hijri_utils_1.formatHijriDate)(dateDayjs) };
    }
    const currentOverride = overrides.get(`${astro.year}:${astro.month}`);
    if (currentOverride && currentOverride.length === 29 && astro.day === 30) {
        const nextMonth = astro.month === 12 ? 1 : astro.month + 1;
        const nextYear = astro.month === 12 ? astro.year + 1 : astro.year;
        return {
            year: nextYear,
            month: nextMonth,
            day: 1,
            label: `${HIJRI_MONTH_NAMES[nextMonth - 1]} 1, ${nextYear}`,
        };
    }
    const prevMonth = astro.month === 1 ? 12 : astro.month - 1;
    const prevYear = astro.month === 1 ? astro.year - 1 : astro.year;
    const prevOverride = overrides.get(`${prevYear}:${prevMonth}`);
    if (prevOverride) {
        const expectedStart = (0, dayjs_1.default)((0, calendar_override_service_1.hijriToGregorian)(prevYear, prevMonth, 1)).add(prevOverride.length, 'day');
        const diff = (0, dayjs_1.default)(dateStr).diff(expectedStart, 'day');
        if (diff === -1) {
            return {
                year: prevYear,
                month: prevMonth,
                day: prevOverride.length,
                label: `${HIJRI_MONTH_NAMES[prevMonth - 1]} ${prevOverride.length}, ${prevYear}`,
            };
        }
        if (diff >= 0 && diff < 30 && diff + 1 !== astro.day) {
            const shiftedDay = diff + 1;
            return {
                year: astro.year,
                month: astro.month,
                day: shiftedDay,
                label: `${HIJRI_MONTH_NAMES[astro.month - 1]} ${shiftedDay}, ${astro.year}`,
            };
        }
    }
    return { ...astro, label: (0, hijri_utils_1.formatHijriDate)(dateDayjs) };
}
function isQiyamNight(hijri, overrides) {
    if (hijri.month !== 9)
        return false;
    const ramadanLength = overrides.get(`${hijri.year}:9`)?.length ?? 30;
    return hijri.day >= 20 && hijri.day < ramadanLength;
}
function toYmd(v) {
    return (v instanceof Date ? v.toISOString() : String(v)).slice(0, 10);
}
let ScheduleBuilderService = ScheduleBuilderService_1 = class ScheduleBuilderService {
    adhanAdapter;
    overrideService;
    prisma;
    configService;
    qiyamConfigService;
    cacheManager;
    logger = new common_1.Logger(ScheduleBuilderService_1.name);
    timezone;
    inFlight = new Map();
    tenantEpoch = new Map();
    globalEpoch = 0;
    constructor(adhanAdapter, overrideService, prisma, configService, qiyamConfigService, cacheManager) {
        this.adhanAdapter = adhanAdapter;
        this.overrideService = overrideService;
        this.prisma = prisma;
        this.configService = configService;
        this.qiyamConfigService = qiyamConfigService;
        this.cacheManager = cacheManager;
        this.timezone = this.configService.get('app.masjidTimezone');
    }
    async loadAdhanConfig() {
        const [versions, periods] = await Promise.all([
            this.prisma.adhanConfigVersion.findMany({
                orderBy: { effectiveFrom: 'asc' },
            }),
            this.prisma.adhanConfigPeriod.findMany({
                where: { deletedAt: null },
                orderBy: { createdAt: 'asc' },
            }),
        ]);
        return {
            versions: versions,
            periods: periods,
        };
    }
    async buildMonth(yearMonth, opts) {
        const masjidId = opts?.masjidId ?? 1;
        const prismaWithMasjid = this.prisma;
        const masjid = await prismaWithMasjid.masjid?.findUnique?.({
            where: { id: masjidId },
        });
        if (prismaWithMasjid.masjid?.findUnique && (!masjid || !masjid.isActive)) {
            throw new Error('Masjid is missing or inactive');
        }
        const tz = masjid?.timezone ?? this.timezone;
        const location = {
            latitude: masjid?.latitude ??
                this.configService.get('app.masjidLatitude'),
            longitude: masjid?.longitude ??
                this.configService.get('app.masjidLongitude'),
            timezone: tz,
        };
        const ruleRows = opts?.rules ??
            (await this.prisma.iqamaRuleVersion.findMany({
                where: { masjidId },
                orderBy: { effectiveFrom: 'asc' },
            }));
        const ruleSetCache = new Map();
        const ruleSetFor = (date) => {
            try {
                const row = (0, iqama_rules_resolver_1.resolveRuleVersion)(date, ruleRows);
                if (!row) {
                    throw new iqama_rules_resolver_1.IqamaRulesError('IQAMA_RULES_MISSING', `No IqamaRuleVersion exists (needed for ${date}). Run the seed or add a version.`);
                }
                let rules = ruleSetCache.get(row.id);
                if (!rules) {
                    rules = (0, iqama_rules_resolver_1.loadRuleSet)(row);
                    ruleSetCache.set(row.id, rules);
                }
                return rules;
            }
            catch (e) {
                if (e instanceof iqama_rules_resolver_1.IqamaRulesError) {
                    this.logger.error(`[iqama rules] ${e.code}: ${e.message}`);
                }
                throw e;
            }
        };
        const adhanConfig = await this.loadAdhanConfig();
        const daysInMonth = dayjs_1.default.tz(`${yearMonth}-01`, tz).daysInMonth();
        const monthStart = `${yearMonth}-01`;
        const monthEnd = `${yearMonth}-${String(daysInMonth).padStart(2, '0')}`;
        const specialPrayers = await this.prisma.specialPrayer.findMany({
            where: { masjidId, date: { gte: monthStart, lte: monthEnd } },
        });
        const eidByDate = new Map();
        for (const sp of specialPrayers) {
            const prayers = JSON.parse(sp.prayers);
            const p1 = prayers.find((p) => p.label === '1st Eid Prayer')?.time ??
                prayers[0]?.time;
            const p2 = prayers.find((p) => p.label === '2nd Eid Prayer')?.time ??
                prayers[1]?.time;
            if (p1) {
                eidByDate.set(sp.date, { prayer1: p1, ...(p2 ? { prayer2: p2 } : {}) });
            }
        }
        const firstDay = dayjs_1.default.tz(`${yearMonth}-01`, tz);
        const hijriYear = (0, hijri_utils_1.getHijriComponents)(firstDay).year;
        const calendarOverrideRows = (await this.prisma.calendarOverride?.findMany({
            where: {
                hijri_year: { in: [hijriYear - 1, hijriYear, hijriYear + 1] },
            },
            select: { hijri_year: true, hijri_month: true, length: true },
        })) ?? [];
        const calendarOverrides = new Map(calendarOverrideRows.map((o) => [`${o.hijri_year}:${o.hijri_month}`, o]));
        const monthOverrides = await this.overrideService.getOverridesForRange(monthStart, monthEnd, masjidId);
        const schedules = [];
        const qiyamConfig = await this.qiyamConfigService.getForYear(hijriYear, masjidId);
        const rawCache = opts?.rawTimesCache ?? new Map();
        const getRawTimes = (date) => {
            const cached = rawCache.get(date);
            if (cached)
                return cached;
            const computed = this.resolveRawTimes(date, tz, adhanConfig, location);
            rawCache.set(date, computed);
            return computed;
        };
        const weeklyCtxCache = new Map();
        const getWeeklyCtx = (date) => {
            const d = dayjs_1.default.tz(date, tz);
            const dayOfWeek = d.day();
            const daysSinceFriday = (dayOfWeek + 2) % 7;
            const weekFridayKey = d
                .subtract(daysSinceFriday, 'day')
                .format('YYYY-MM-DD');
            const cached = weeklyCtxCache.get(weekFridayKey);
            if (cached)
                return cached;
            const ctx = this.buildWeeklyContext(date, tz, adhanConfig, location, rawCache);
            weeklyCtxCache.set(weekFridayKey, ctx);
            return ctx;
        };
        for (let day = 1; day <= daysInMonth; day++) {
            const date = `${yearMonth}-${String(day).padStart(2, '0')}`;
            const { raw, effectiveMethod, azanCustomized } = getRawTimes(date);
            const overrides = monthOverrides.filter((o) => toYmd(o.startDate) <= date && toYmd(o.endDate) >= date);
            const weeklyCtx = getWeeklyCtx(date);
            const ruleSet = ruleSetFor(date);
            const iqamaTimes = this.computeIqama(ruleSet, date, raw, weeklyCtx);
            const rawAzanMap = {
                fajr: raw.fajr,
                dhuhr: raw.dhuhr,
                asr: raw.asr,
                maghrib: raw.maghrib,
                isha: raw.isha,
            };
            const { iqamaTimes: overridden, hasOverrides } = this.overrideService.applyOverrides(rawAzanMap, iqamaTimes, overrides);
            const finalIqama = { ...overridden };
            const clamped = {};
            for (const key of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) {
                const g = (0, iqama_guardrail_1.applyIqamaGuardrail)(overridden[key], rawAzanMap[key], key === 'fajr' ? raw.sunrise : undefined, ruleSet[key].rounding?.mode === 'FLOOR');
                finalIqama[key] = g.iqama;
                clamped[key] = g.clamped;
            }
            const fajrConflict = (0, iqama_guardrail_1.toMin)(finalIqama.fajr) >
                (0, iqama_guardrail_1.toMin)((0, time_utils_1.formatHHmm)(raw.sunrise)) - iqama_guardrail_1.FAJR_SUNRISE_BUFFER_MIN;
            const dateDayjs = dayjs_1.default.tz(date, tz);
            const effectiveHijri = resolveEffectiveHijri(date, dateDayjs, calendarOverrides);
            const eidEntry = eidByDate.get(date);
            const schedule = {
                date,
                timezone: tz,
                hijri_date: effectiveHijri.label,
                hijri_day: effectiveHijri.day,
                hijri_month: effectiveHijri.month,
                day_of_week: dateDayjs.format('dddd'),
                is_dst: (0, is_dst_1.isDstActive)(date, tz),
                ...(fajrConflict ? { iqama_conflict: true } : {}),
                fajr: {
                    azan: (0, time_utils_1.formatHHmm)(raw.fajr),
                    iqama: finalIqama.fajr,
                    ...(azanCustomized['fajr'] ? { azan_customized: true } : {}),
                    ...(clamped['fajr'] ? { iqama_clamped: true } : {}),
                    ...(fajrConflict ? { iqama_conflict: true } : {}),
                },
                sunrise: (0, time_utils_1.formatHHmm)(raw.sunrise),
                dhuhr: {
                    azan: (0, time_utils_1.formatHHmm)(raw.dhuhr),
                    iqama: finalIqama.dhuhr,
                    ...(azanCustomized['dhuhr'] ? { azan_customized: true } : {}),
                    ...(clamped['dhuhr'] ? { iqama_clamped: true } : {}),
                },
                asr: {
                    azan: (0, time_utils_1.formatHHmm)(raw.asr),
                    iqama: finalIqama.asr,
                    ...(azanCustomized['asr'] ? { azan_customized: true } : {}),
                    ...(clamped['asr'] ? { iqama_clamped: true } : {}),
                },
                asr_hanafi: (0, time_utils_1.formatHHmm)(raw.asrHanafi ?? raw.asr),
                maghrib: {
                    azan: (0, time_utils_1.formatHHmm)(raw.maghrib),
                    iqama: finalIqama.maghrib,
                    ...(azanCustomized['maghrib'] ? { azan_customized: true } : {}),
                    ...(clamped['maghrib'] ? { iqama_clamped: true } : {}),
                },
                isha: {
                    azan: (0, time_utils_1.formatHHmm)(raw.isha),
                    iqama: finalIqama.isha,
                    ...(azanCustomized['isha'] ? { azan_customized: true } : {}),
                    ...(clamped['isha'] ? { iqama_clamped: true } : {}),
                },
                ...(eidEntry
                    ? {
                        eid_prayer_1: eidEntry.prayer1,
                        ...(eidEntry.prayer2 ? { eid_prayer_2: eidEntry.prayer2 } : {}),
                    }
                    : {}),
                ...(qiyamConfig && isQiyamNight(effectiveHijri, calendarOverrides)
                    ? { qiyam_time: qiyamConfig.start_time }
                    : {}),
                metadata: {
                    calculation_method: effectiveMethod,
                    has_overrides: hasOverrides,
                },
            };
            schedules.push(schedule);
        }
        return schedules;
    }
    resolveRawTimes(date, tz, adhanConfig, location) {
        const dateObj = dayjs_1.default.tz(`${date}T12:00:00`, tz).toDate();
        const azanCustomized = {};
        if (adhanConfig.versions.length > 0) {
            try {
                const resolved = (0, adhan_config_resolver_1.resolveAdhanSettings)(date, adhanConfig.versions, adhanConfig.periods);
                const raw = this.adhanAdapter.getPrayerTimesFromConfig(dateObj, resolved, location);
                for (const key of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) {
                    azanCustomized[key] =
                        (resolved.perPrayer[key]
                            ?.offsetMinutes ?? 0) !== 0 ||
                            raw.azanClamped[key] === true;
                }
                return {
                    raw,
                    effectiveMethod: resolved.general.method,
                    azanCustomized,
                };
            }
            catch {
            }
        }
        return {
            raw: this.adhanAdapter.getPrayerTimes(dateObj, location),
            effectiveMethod: 'ISNA',
            azanCustomized: {},
        };
    }
    buildWeeklyContext(date, tz, adhanConfig, location, rawCache) {
        const d = dayjs_1.default.tz(date, tz);
        const dayOfWeek = d.day();
        const daysSinceFriday = (dayOfWeek + 2) % 7;
        const weekStart = d.subtract(daysSinceFriday, 'day');
        const rawWeek = [];
        for (let i = 0; i < 7; i++) {
            const weekDate = weekStart.add(i, 'day');
            const weekDateStr = weekDate.format('YYYY-MM-DD');
            let resolved = rawCache?.get(weekDateStr);
            if (!resolved) {
                resolved = this.resolveRawTimes(weekDateStr, tz, adhanConfig, location);
                rawCache?.set(weekDateStr, resolved);
            }
            rawWeek.push({ date: weekDateStr, raw: resolved.raw });
        }
        return rawWeek;
    }
    computeIqama(rules, date, raw, week) {
        const out = {};
        for (const p of iqama_rules_types_1.PRAYER_NAMES) {
            const ctx = (d, r) => (0, iqama_rules_evaluator_1.toDayCtx)(d, r[p], p === 'fajr' ? r.sunrise : undefined);
            out[p] = (0, iqama_rules_evaluator_1.evaluateRule)(rules[p], ctx(date, raw), week.map((w) => ctx(w.date, w.raw)));
        }
        return out;
    }
    async getMonth(yearMonth, masjidId = 1) {
        const globalEpoch = this.globalEpoch;
        const tenantEpoch = this.tenantEpoch.get(masjidId) ?? 0;
        const cacheKey = `schedule:${masjidId}:g${globalEpoch}:t${tenantEpoch}:${yearMonth}`;
        const cached = await this.cacheManager.get(cacheKey);
        if (cached) {
            return cached;
        }
        const existing = this.inFlight.get(cacheKey);
        if (existing) {
            return existing;
        }
        const build = this.buildMonth(yearMonth, { masjidId })
            .then(async (schedules) => {
            if (this.inFlight.get(cacheKey) === build) {
                await this.cacheManager.set(cacheKey, schedules);
            }
            return schedules;
        })
            .finally(() => {
            if (this.inFlight.get(cacheKey) === build) {
                this.inFlight.delete(cacheKey);
            }
        });
        this.inFlight.set(cacheKey, build);
        return build;
    }
    async invalidateCache(_startDate, _endDate, masjidId = 1) {
        if (masjidId === 0) {
            this.globalEpoch++;
            this.inFlight.clear();
            return;
        }
        this.tenantEpoch.set(masjidId, (this.tenantEpoch.get(masjidId) ?? 0) + 1);
        const prefix = `schedule:${masjidId}:`;
        for (const key of this.inFlight.keys()) {
            if (key.startsWith(prefix))
                this.inFlight.delete(key);
        }
    }
};
exports.ScheduleBuilderService = ScheduleBuilderService;
exports.ScheduleBuilderService = ScheduleBuilderService = ScheduleBuilderService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(1, (0, common_1.Inject)((0, common_1.forwardRef)(() => override_service_1.OverrideService))),
    __param(5, (0, common_1.Inject)(cache_manager_1.CACHE_MANAGER)),
    __metadata("design:paramtypes", [adhan_adapter_1.AdhanAdapter, override_service_1.OverrideService, prisma_service_1.PrismaService, config_1.ConfigService, qiyam_config_service_1.QiyamConfigService, Object])
], ScheduleBuilderService);
//# sourceMappingURL=schedule-builder.service.js.map