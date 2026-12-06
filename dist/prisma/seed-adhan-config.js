"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const adapter_libsql_1 = require("@prisma/adapter-libsql");
const DATABASE_URL = process.env['DATABASE_URL'] ?? 'file:./prisma/db.sqlite';
const adapter = new adapter_libsql_1.PrismaLibSql({ url: DATABASE_URL });
const prisma = new client_1.PrismaClient({ adapter });
async function main() {
    const baseSettings = {
        general: {
            method: 'NorthAmerica',
            madhab: 'shafi',
            highLatitudeRule: 'TwilightAngle',
            polarCircleResolution: 'Unresolved',
            rounding: 'Nearest',
        },
        prayers: {},
    };
    const existingBase = await prisma.adhanConfigVersion.findFirst({
        where: { effectiveFrom: '1970-01-01' },
    });
    if (!existingBase) {
        await prisma.adhanConfigVersion.create({
            data: {
                effectiveFrom: '1970-01-01',
                settings: JSON.stringify(baseSettings),
                createdBy: 'seed',
            },
        });
    }
    const unified2027Settings = {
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
    };
    const existing2027 = await prisma.adhanConfigVersion.findFirst({
        where: { effectiveFrom: '2027-01-01' },
    });
    if (!existing2027) {
        await prisma.adhanConfigVersion.create({
            data: {
                effectiveFrom: '2027-01-01',
                settings: JSON.stringify(unified2027Settings),
                createdBy: 'seed',
            },
        });
        console.log('Created unified Greater Vancouver Adhan config for 2027');
    }
    const ishaOffsetSettings = {
        prayers: {
            isha: { offsetMinutes: -6 },
        },
    };
    for (const year of [2026]) {
        const existing = await prisma.adhanConfigPeriod.findFirst({
            where: {
                label: `Summer Isha Adjustment ${year}`,
                deletedAt: null,
            },
        });
        if (!existing) {
            await prisma.adhanConfigPeriod.create({
                data: {
                    label: `Summer Isha Adjustment ${year}`,
                    startDate: `${year}-05-01`,
                    endDate: `${year}-07-31`,
                    settings: JSON.stringify(ishaOffsetSettings),
                    createdBy: 'seed',
                },
            });
            console.log(`Created Summer Isha Adjustment period for ${year}`);
        }
    }
    console.log('Adhan config seeded successfully.');
}
main()
    .catch((e) => {
    console.error(e);
    process.exit(1);
})
    .finally(() => prisma.$disconnect());
//# sourceMappingURL=seed-adhan-config.js.map