"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.versionRow = exports.TEST_V1_DATE = exports.TEST_TZ = void 0;
exports.defaultAdhanConfig = defaultAdhanConfig;
exports.makeStack = makeStack;
exports.freezeDate = freezeDate;
const testing_1 = require("@nestjs/testing");
const config_1 = require("@nestjs/config");
const cache_manager_1 = require("@nestjs/cache-manager");
const adhan_adapter_1 = require("../adhan/adhan.adapter");
const qiyam_config_service_1 = require("../hijri-calendar/qiyam-config.service");
const override_service_1 = require("../override/override.service");
const prisma_service_1 = require("../prisma/prisma.service");
const schedule_builder_service_1 = require("../schedule-builder/schedule-builder.service");
const iqama_rules_service_1 = require("./iqama-rules.service");
const iqama_rules_seed_1 = require("./iqama-rules.seed");
exports.TEST_TZ = 'Etc/GMT+7';
exports.TEST_V1_DATE = '2026-11-13';
const versionRow = (id, effectiveFrom, rules = iqama_rules_seed_1.DEFAULT_RULE_SET) => ({
    id,
    effectiveFrom,
    settings: JSON.stringify(rules),
    reason: null,
    createdBy: 'test',
    createdAt: new Date(),
});
exports.versionRow = versionRow;
function defaultAdhanConfig(unified2027 = false) {
    const settings = JSON.stringify({
        general: {
            method: 'NorthAmerica',
            madhab: 'shafi',
            highLatitudeRule: 'TwilightAngle',
            polarCircleResolution: 'Unresolved',
            rounding: 'Nearest',
        },
        prayers: {},
    });
    const unifiedSettings = JSON.stringify({
        general: {
            method: 'NorthAmerica',
            madhab: 'shafi',
            highLatitudeRule: 'MiddleOfTheNight',
            polarCircleResolution: 'Unresolved',
            rounding: 'Nearest',
        },
        prayers: {
            fajr: { notBefore: '03:15' },
            dhuhr: { offsetMinutes: 2 },
            maghrib: { offsetMinutes: 1 },
            isha: { notAfter: '23:00' },
        },
    });
    const versions = [
        {
            id: 1,
            effectiveFrom: '1970-01-01',
            settings,
            createdBy: 'test',
            createdAt: new Date(),
        },
        ...(unified2027
            ? [
                {
                    id: 2,
                    effectiveFrom: '2027-01-01',
                    settings: unifiedSettings,
                    createdBy: 'test',
                    createdAt: new Date(),
                },
            ]
            : []),
    ];
    const allSummerPeriods = Array.from({ length: 12 }, (_, i) => ({
        id: i + 1,
        label: `Summer Isha Adjustment ${2026 + i}`,
        startDate: `${2026 + i}-05-01`,
        endDate: `${2026 + i}-07-31`,
        settings: JSON.stringify({ prayers: { isha: { offsetMinutes: -6 } } }),
        createdBy: 'test',
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
    }));
    const periods = unified2027
        ? allSummerPeriods.filter((period) => period.startDate.slice(0, 4) === '2026')
        : allSummerPeriods;
    return { versions, periods };
}
async function makeStack(opts) {
    const adhan = opts.adhanConfig
        ? defaultAdhanConfig(opts.unified2027)
        : { versions: [], periods: [] };
    const rows = opts.rows ?? [(0, exports.versionRow)(1, exports.TEST_V1_DATE)];
    const cfg = {
        'app.masjidLatitude': 49.2652047,
        'app.masjidLongitude': -122.7878735,
        'app.masjidTimezone': opts.tz ?? exports.TEST_TZ,
    };
    const iqamaRuleVersion = {
        findMany: vi.fn((args) => {
            const targetMasjidId = args?.where?.masjidId ?? 1;
            return Promise.resolve([...rows]
                .filter((r) => (r.masjidId ?? 1) === targetMasjidId)
                .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom) || a.id - b.id));
        }),
        findFirst: vi.fn((args) => {
            const targetMasjidId = args?.where?.masjidId ?? 1;
            const latest = [...rows]
                .filter((r) => (r.masjidId ?? 1) === targetMasjidId)
                .sort((a, b) => b.id - a.id)[0];
            return Promise.resolve(latest ? { id: latest.id } : null);
        }),
        create: vi.fn(({ data, }) => {
            const row = {
                id: rows.length + 1,
                createdAt: new Date(),
                masjidId: data.masjidId ?? 1,
                ...data,
            };
            rows.push(row);
            return Promise.resolve(row);
        }),
    };
    const masjid = opts.masjids
        ? {
            findUnique: vi.fn(({ where: { id } }) => {
                const entry = opts.masjids?.[id];
                return Promise.resolve(entry
                    ? {
                        id,
                        name: entry.name,
                        timezone: entry.timezone ?? opts.tz ?? exports.TEST_TZ,
                        isActive: entry.isActive ?? true,
                    }
                    : null);
            }),
        }
        : undefined;
    const prisma = {
        $queryRaw: vi.fn().mockResolvedValue(opts.overrides ?? []),
        specialPrayer: { findMany: vi.fn().mockResolvedValue([]) },
        adhanConfigVersion: {
            findMany: vi.fn().mockResolvedValue(adhan.versions),
        },
        adhanConfigPeriod: { findMany: vi.fn().mockResolvedValue(adhan.periods) },
        iqamaRuleVersion,
        ...(masjid ? { masjid } : {}),
    };
    const module = await testing_1.Test.createTestingModule({
        providers: [
            schedule_builder_service_1.ScheduleBuilderService,
            iqama_rules_service_1.IqamaRulesService,
            adhan_adapter_1.AdhanAdapter,
            override_service_1.OverrideService,
            { provide: prisma_service_1.PrismaService, useValue: prisma },
            { provide: config_1.ConfigService, useValue: { get: (k) => cfg[k] } },
            {
                provide: qiyam_config_service_1.QiyamConfigService,
                useValue: { getForYear: vi.fn().mockResolvedValue(null) },
            },
            { provide: cache_manager_1.CACHE_MANAGER, useValue: {} },
        ],
    }).compile();
    return {
        builder: module.get(schedule_builder_service_1.ScheduleBuilderService),
        service: module.get(iqama_rules_service_1.IqamaRulesService),
        prisma,
        rows,
    };
}
function freezeDate(iso) {
    vi.useFakeTimers({
        now: new Date(iso),
        toFake: ['Date'],
    });
}
//# sourceMappingURL=testing.js.map