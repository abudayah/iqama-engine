PRAGMA foreign_keys=OFF;

CREATE TABLE "new_AdminAccount" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "passwordHash" TEXT,
    "email" TEXT NOT NULL,
    "displayName" TEXT,
    "avatarUrl" TEXT,
    "role" TEXT NOT NULL,
    "masjidId" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "lastLoginAt" DATETIME,
    CONSTRAINT "AdminAccount_masjidId_fkey" FOREIGN KEY ("masjidId") REFERENCES "Masjid" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

INSERT INTO "new_AdminAccount" (
    "id", "passwordHash", "email", "displayName", "avatarUrl", "role", "masjidId", "isActive", "createdAt", "updatedAt", "lastLoginAt"
)
SELECT
    "id",
    "passwordHash",
    COALESCE(
        NULLIF(trim("email"), ''),
        CASE
            WHEN instr("username", '@') > 0 THEN lower(trim("username"))
            ELSE lower(trim("username")) || '@local.invalid'
        END
    ),
    "displayName",
    "avatarUrl",
    "role",
    "masjidId",
    "isActive",
    "createdAt",
    "updatedAt",
    "lastLoginAt"
FROM "AdminAccount";

DROP TABLE "AdminAccount";
ALTER TABLE "new_AdminAccount" RENAME TO "AdminAccount";

CREATE UNIQUE INDEX "AdminAccount_email_key" ON "AdminAccount"("email");
CREATE INDEX "AdminAccount_masjidId_role_idx" ON "AdminAccount"("masjidId", "role");

PRAGMA foreign_keys=ON;
