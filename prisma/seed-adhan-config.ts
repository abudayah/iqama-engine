/**
 * seed-adhan-config.ts
 *
 * Seeds the historical 1970 Adhan configuration and the unified Greater
 * Vancouver configuration effective 2027-01-01. The 2026 Summer Isha -6 min
 * period is retained for historical compatibility and is not seeded for 2027+.
 *
 * Run: npx ts-node prisma/seed-adhan-config.ts
 * Or add to package.json prisma.seed and run: npx prisma db seed
 */

import { PrismaClient } from '@prisma/client';
import { PrismaLibSql } from '@prisma/adapter-libsql';

const DATABASE_URL = process.env['DATABASE_URL'] ?? 'file:./prisma/db.sqlite';

const adapter = new PrismaLibSql({ url: DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  // Preserve the historical base version while allowing this seed to be
  // safely re-run after new effective-dated configuration versions are added.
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

  // ─── Summer Isha -6 offset period (2026 only) ──────────────────────────────
  // This reproduces the `params.methodAdjustments.isha = -6` for May–Jul
  // that was previously hardcoded in the adapter for this latitude.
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
