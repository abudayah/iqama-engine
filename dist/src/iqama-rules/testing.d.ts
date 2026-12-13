import { ScheduleBuilderService } from '../schedule-builder/schedule-builder.service';
import { IqamaRulesService } from './iqama-rules.service';
import { IqamaRuleVersionRecord, RuleSet } from './iqama-rules.types';
export declare const TEST_TZ = "Etc/GMT+7";
export declare const TEST_V1_DATE = "2026-11-13";
export declare const versionRow: (id: number, effectiveFrom: string, rules?: RuleSet) => IqamaRuleVersionRecord;
export declare function defaultAdhanConfig(unified2027?: boolean): {
    versions: {
        id: number;
        effectiveFrom: string;
        settings: string;
        createdBy: string;
        createdAt: Date;
    }[];
    periods: {
        id: number;
        label: string;
        startDate: string;
        endDate: string;
        settings: string;
        createdBy: string;
        createdAt: Date;
        updatedAt: Date;
        deletedAt: null;
    }[];
};
export declare function makeStack(opts: {
    rows?: IqamaRuleVersionRecord[];
    adhanConfig?: boolean;
    unified2027?: boolean;
    tz?: string;
    overrides?: unknown[];
    masjids?: Record<number, {
        name: string;
        timezone?: string;
        isActive?: boolean;
    }>;
}): Promise<{
    builder: ScheduleBuilderService;
    service: IqamaRulesService;
    prisma: {
        $queryRaw: import("vitest", { with: { "resolution-mode": "import" } }).Mock<import("../../node_modules/vitest/dist/chunks/config.d.BpJq6tRA.js", { with: { "resolution-mode": "import" } }).w>;
        specialPrayer: {
            findMany: import("vitest", { with: { "resolution-mode": "import" } }).Mock<import("../../node_modules/vitest/dist/chunks/config.d.BpJq6tRA.js", { with: { "resolution-mode": "import" } }).w>;
        };
        adhanConfigVersion: {
            findMany: import("vitest", { with: { "resolution-mode": "import" } }).Mock<import("../../node_modules/vitest/dist/chunks/config.d.BpJq6tRA.js", { with: { "resolution-mode": "import" } }).w>;
        };
        adhanConfigPeriod: {
            findMany: import("vitest", { with: { "resolution-mode": "import" } }).Mock<import("../../node_modules/vitest/dist/chunks/config.d.BpJq6tRA.js", { with: { "resolution-mode": "import" } }).w>;
        };
        iqamaRuleVersion: {
            findMany: import("vitest", { with: { "resolution-mode": "import" } }).Mock<(args?: {
                where?: {
                    masjidId?: number;
                };
            }) => Promise<(IqamaRuleVersionRecord & {
                masjidId?: number;
            })[]>>;
            findFirst: import("vitest", { with: { "resolution-mode": "import" } }).Mock<(args?: {
                where?: {
                    masjidId?: number;
                };
            }) => Promise<{
                id: number;
            } | null>>;
            create: import("vitest", { with: { "resolution-mode": "import" } }).Mock<({ data, }: {
                data: {
                    masjidId?: number;
                    effectiveFrom: string;
                    settings: string;
                    createdBy: string;
                    reason?: string | null;
                };
            }) => Promise<{
                effectiveFrom: string;
                settings: string;
                createdBy: string;
                reason?: string | null;
                id: number;
                createdAt: Date;
                masjidId: number;
            }>>;
        };
        masjid?: {
            findUnique: import("vitest", { with: { "resolution-mode": "import" } }).Mock<({ where: { id } }: {
                where: {
                    id: number;
                };
            }) => Promise<{
                id: number;
                name: string;
                timezone: string;
                isActive: boolean;
            } | null>>;
        } | undefined;
    };
    rows: (IqamaRuleVersionRecord & {
        masjidId?: number;
    })[];
}>;
export declare function freezeDate(iso: string): void;
