-- AlterTable
ALTER TABLE "Masjid" ADD COLUMN "themeColor" TEXT;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_AdminAccount" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "masjidId" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "lastLoginAt" DATETIME,
    CONSTRAINT "AdminAccount_masjidId_fkey" FOREIGN KEY ("masjidId") REFERENCES "Masjid" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_AdminAccount" ("createdAt", "id", "isActive", "lastLoginAt", "masjidId", "passwordHash", "role", "updatedAt", "username") SELECT "createdAt", "id", "isActive", "lastLoginAt", "masjidId", "passwordHash", "role", "updatedAt", "username" FROM "AdminAccount";
DROP TABLE "AdminAccount";
ALTER TABLE "new_AdminAccount" RENAME TO "AdminAccount";
CREATE UNIQUE INDEX "AdminAccount_username_key" ON "AdminAccount"("username");
CREATE INDEX "AdminAccount_masjidId_role_idx" ON "AdminAccount"("masjidId", "role");
CREATE TABLE "new_AdminSession" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "adminId" INTEGER NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "csrfHash" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AdminSession_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "AdminAccount" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_AdminSession" ("adminId", "createdAt", "csrfHash", "expiresAt", "id", "tokenHash") SELECT "adminId", "createdAt", "csrfHash", "expiresAt", "id", "tokenHash" FROM "AdminSession";
DROP TABLE "AdminSession";
ALTER TABLE "new_AdminSession" RENAME TO "AdminSession";
CREATE UNIQUE INDEX "AdminSession_tokenHash_key" ON "AdminSession"("tokenHash");
CREATE INDEX "AdminSession_adminId_expiresAt_idx" ON "AdminSession"("adminId", "expiresAt");
CREATE TABLE "new_ApiCredential" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "masjidId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "keyPrefix" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "scopes" TEXT NOT NULL,
    "createdBy" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" DATETIME,
    "expiresAt" DATETIME,
    "revokedAt" DATETIME,
    CONSTRAINT "ApiCredential_masjidId_fkey" FOREIGN KEY ("masjidId") REFERENCES "Masjid" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_ApiCredential" ("createdAt", "createdBy", "expiresAt", "id", "keyHash", "keyPrefix", "lastUsedAt", "masjidId", "name", "revokedAt", "scopes") SELECT "createdAt", "createdBy", "expiresAt", "id", "keyHash", "keyPrefix", "lastUsedAt", "masjidId", "name", "revokedAt", "scopes" FROM "ApiCredential";
DROP TABLE "ApiCredential";
ALTER TABLE "new_ApiCredential" RENAME TO "ApiCredential";
CREATE UNIQUE INDEX "ApiCredential_keyHash_key" ON "ApiCredential"("keyHash");
CREATE INDEX "ApiCredential_masjidId_revokedAt_idx" ON "ApiCredential"("masjidId", "revokedAt");
CREATE TABLE "new_AuditLog" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "actorId" INTEGER,
    "actorRole" TEXT NOT NULL,
    "masjidId" INTEGER,
    "action" TEXT NOT NULL,
    "resourceType" TEXT NOT NULL,
    "resourceId" TEXT,
    "beforeJson" TEXT,
    "afterJson" TEXT,
    "requestId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "AdminAccount" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "AuditLog_masjidId_fkey" FOREIGN KEY ("masjidId") REFERENCES "Masjid" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_AuditLog" ("action", "actorId", "actorRole", "afterJson", "beforeJson", "createdAt", "id", "masjidId", "requestId", "resourceId", "resourceType") SELECT "action", "actorId", "actorRole", "afterJson", "beforeJson", "createdAt", "id", "masjidId", "requestId", "resourceId", "resourceType" FROM "AuditLog";
DROP TABLE "AuditLog";
ALTER TABLE "new_AuditLog" RENAME TO "AuditLog";
CREATE INDEX "AuditLog_masjidId_createdAt_idx" ON "AuditLog"("masjidId", "createdAt");
CREATE INDEX "AuditLog_actorId_createdAt_idx" ON "AuditLog"("actorId", "createdAt");
CREATE TABLE "new_IqamaRuleVersion" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "masjidId" INTEGER NOT NULL,
    "effectiveFrom" TEXT NOT NULL,
    "settings" TEXT NOT NULL,
    "reason" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IqamaRuleVersion_masjidId_fkey" FOREIGN KEY ("masjidId") REFERENCES "Masjid" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_IqamaRuleVersion" ("createdAt", "createdBy", "effectiveFrom", "id", "masjidId", "reason", "settings") SELECT "createdAt", "createdBy", "effectiveFrom", "id", "masjidId", "reason", "settings" FROM "IqamaRuleVersion";
DROP TABLE "IqamaRuleVersion";
ALTER TABLE "new_IqamaRuleVersion" RENAME TO "IqamaRuleVersion";
CREATE INDEX "IqamaRuleVersion_masjidId_effectiveFrom_idx" ON "IqamaRuleVersion"("masjidId", "effectiveFrom");
CREATE TABLE "new_Override" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "masjidId" INTEGER NOT NULL,
    "prayer" TEXT NOT NULL,
    "overrideType" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "startDate" DATETIME NOT NULL,
    "endDate" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "Override_masjidId_fkey" FOREIGN KEY ("masjidId") REFERENCES "Masjid" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Override" ("createdAt", "deletedAt", "endDate", "id", "masjidId", "overrideType", "prayer", "startDate", "updatedAt", "value") SELECT "createdAt", "deletedAt", "endDate", "id", "masjidId", "overrideType", "prayer", "startDate", "updatedAt", "value" FROM "Override";
DROP TABLE "Override";
ALTER TABLE "new_Override" RENAME TO "Override";
CREATE INDEX "Override_masjidId_prayer_startDate_endDate_idx" ON "Override"("masjidId", "prayer", "startDate", "endDate");
CREATE TABLE "new_QiyamConfig" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "masjidId" INTEGER NOT NULL,
    "hijri_year" INTEGER NOT NULL,
    "start_time" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "QiyamConfig_masjidId_fkey" FOREIGN KEY ("masjidId") REFERENCES "Masjid" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_QiyamConfig" ("createdAt", "hijri_year", "id", "masjidId", "start_time", "updatedAt") SELECT "createdAt", "hijri_year", "id", "masjidId", "start_time", "updatedAt" FROM "QiyamConfig";
DROP TABLE "QiyamConfig";
ALTER TABLE "new_QiyamConfig" RENAME TO "QiyamConfig";
CREATE INDEX "QiyamConfig_masjidId_idx" ON "QiyamConfig"("masjidId");
CREATE UNIQUE INDEX "QiyamConfig_masjidId_hijri_year_key" ON "QiyamConfig"("masjidId", "hijri_year");
CREATE TABLE "new_SpecialPrayer" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "masjidId" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "hijri_year" INTEGER NOT NULL,
    "date" TEXT NOT NULL,
    "prayers" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SpecialPrayer_masjidId_fkey" FOREIGN KEY ("masjidId") REFERENCES "Masjid" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_SpecialPrayer" ("createdAt", "date", "hijri_year", "id", "masjidId", "prayers", "type", "updatedAt") SELECT "createdAt", "date", "hijri_year", "id", "masjidId", "prayers", "type", "updatedAt" FROM "SpecialPrayer";
DROP TABLE "SpecialPrayer";
ALTER TABLE "new_SpecialPrayer" RENAME TO "SpecialPrayer";
CREATE INDEX "SpecialPrayer_masjidId_hijri_year_idx" ON "SpecialPrayer"("masjidId", "hijri_year");
CREATE UNIQUE INDEX "SpecialPrayer_masjidId_hijri_year_type_key" ON "SpecialPrayer"("masjidId", "hijri_year", "type");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
