PRAGMA foreign_keys=OFF;
CREATE TABLE "Masjid" (
 "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
 "slug" TEXT NOT NULL,
 "name" TEXT NOT NULL,
 "address" TEXT,
 "latitude" REAL NOT NULL,
 "longitude" REAL NOT NULL,
 "timezone" TEXT NOT NULL,
 "themeColor" TEXT,
 "isActive" BOOLEAN NOT NULL DEFAULT true,
 "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" DATETIME NOT NULL
);
CREATE UNIQUE INDEX "Masjid_slug_key" ON "Masjid"("slug");
INSERT INTO "Masjid" ("id","slug","name","address","latitude","longitude","timezone","isActive","createdAt","updatedAt")
VALUES (1,'masjid-al-hidayah','Masjid al-Hidayah','2626 Kingsway Ave, Port Coquitlam, BC',49.2652047,-122.7878735,'America/Vancouver',true,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);

ALTER TABLE "Override" ADD COLUMN "masjidId" INTEGER NOT NULL DEFAULT 1 REFERENCES "Masjid"("id");
CREATE INDEX "Override_masjidId_prayer_startDate_endDate_idx" ON "Override"("masjidId","prayer","startDate","endDate");
ALTER TABLE "IqamaRuleVersion" ADD COLUMN "masjidId" INTEGER NOT NULL DEFAULT 1 REFERENCES "Masjid"("id");
CREATE INDEX "IqamaRuleVersion_masjidId_effectiveFrom_idx" ON "IqamaRuleVersion"("masjidId","effectiveFrom");

ALTER TABLE "SpecialPrayer" RENAME TO "SpecialPrayer_legacy";
CREATE TABLE "SpecialPrayer" (
 "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
 "masjidId" INTEGER NOT NULL REFERENCES "Masjid"("id"),
 "type" TEXT NOT NULL,
 "hijri_year" INTEGER NOT NULL,
 "date" TEXT NOT NULL,
 "prayers" TEXT NOT NULL,
 "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" DATETIME NOT NULL
);
INSERT INTO "SpecialPrayer" ("id","masjidId","type","hijri_year","date","prayers","createdAt","updatedAt")
SELECT "id",1,"type","hijri_year","date","prayers","createdAt","updatedAt" FROM "SpecialPrayer_legacy";
DROP TABLE "SpecialPrayer_legacy";
CREATE UNIQUE INDEX "SpecialPrayer_masjidId_hijri_year_type_key" ON "SpecialPrayer"("masjidId","hijri_year","type");
CREATE INDEX "SpecialPrayer_masjidId_hijri_year_idx" ON "SpecialPrayer"("masjidId","hijri_year");

ALTER TABLE "QiyamConfig" RENAME TO "QiyamConfig_legacy";
CREATE TABLE "QiyamConfig" (
 "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
 "masjidId" INTEGER NOT NULL REFERENCES "Masjid"("id"),
 "hijri_year" INTEGER NOT NULL,
 "start_time" TEXT NOT NULL,
 "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" DATETIME NOT NULL
);
INSERT INTO "QiyamConfig" ("id","masjidId","hijri_year","start_time","createdAt","updatedAt")
SELECT "id",1,"hijri_year","start_time","createdAt","updatedAt" FROM "QiyamConfig_legacy";
DROP TABLE "QiyamConfig_legacy";
CREATE UNIQUE INDEX "QiyamConfig_masjidId_hijri_year_key" ON "QiyamConfig"("masjidId","hijri_year");
CREATE INDEX "QiyamConfig_masjidId_idx" ON "QiyamConfig"("masjidId");

CREATE TABLE "AdminAccount" (
 "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
 "username" TEXT NOT NULL,
 "passwordHash" TEXT NOT NULL,
 "role" TEXT NOT NULL,
 "masjidId" INTEGER REFERENCES "Masjid"("id"),
 "isActive" BOOLEAN NOT NULL DEFAULT true,
 "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" DATETIME NOT NULL,
 "lastLoginAt" DATETIME
);
CREATE UNIQUE INDEX "AdminAccount_username_key" ON "AdminAccount"("username");
CREATE INDEX "AdminAccount_masjidId_role_idx" ON "AdminAccount"("masjidId","role");

CREATE TABLE "ApiCredential" (
 "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
 "masjidId" INTEGER NOT NULL REFERENCES "Masjid"("id"),
 "name" TEXT NOT NULL,
 "keyPrefix" TEXT NOT NULL,
 "keyHash" TEXT NOT NULL,
 "scopes" TEXT NOT NULL,
 "createdBy" INTEGER,
 "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "lastUsedAt" DATETIME,
 "expiresAt" DATETIME,
 "revokedAt" DATETIME
);
CREATE UNIQUE INDEX "ApiCredential_keyHash_key" ON "ApiCredential"("keyHash");
CREATE INDEX "ApiCredential_masjidId_revokedAt_idx" ON "ApiCredential"("masjidId","revokedAt");

CREATE TABLE "AdminSession" (
 "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
 "adminId" INTEGER NOT NULL REFERENCES "AdminAccount"("id") ON DELETE CASCADE,
 "tokenHash" TEXT NOT NULL,
 "csrfHash" TEXT NOT NULL,
 "expiresAt" DATETIME NOT NULL,
 "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "AdminSession_tokenHash_key" ON "AdminSession"("tokenHash");
CREATE INDEX "AdminSession_adminId_expiresAt_idx" ON "AdminSession"("adminId","expiresAt");

CREATE TABLE "AuditLog" (
 "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
 "actorId" INTEGER REFERENCES "AdminAccount"("id"),
 "actorRole" TEXT NOT NULL,
 "masjidId" INTEGER REFERENCES "Masjid"("id"),
 "action" TEXT NOT NULL,
 "resourceType" TEXT NOT NULL,
 "resourceId" TEXT,
 "beforeJson" TEXT,
 "afterJson" TEXT,
 "requestId" TEXT,
 "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "AuditLog_masjidId_createdAt_idx" ON "AuditLog"("masjidId","createdAt");
CREATE INDEX "AuditLog_actorId_createdAt_idx" ON "AuditLog"("actorId","createdAt");
PRAGMA foreign_keys=ON;
