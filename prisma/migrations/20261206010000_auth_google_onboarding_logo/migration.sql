-- Additive identity, onboarding and masjid branding support.
ALTER TABLE "Masjid" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "Masjid" ADD COLUMN "logoKey" TEXT;
ALTER TABLE "Masjid" ADD COLUMN "logoUrl" TEXT;
ALTER TABLE "Masjid" ADD COLUMN "logoMimeType" TEXT;
ALTER TABLE "Masjid" ADD COLUMN "logoUpdatedAt" DATETIME;

ALTER TABLE "AdminAccount" RENAME COLUMN "passwordHash" TO "passwordHash_legacy";
ALTER TABLE "AdminAccount" ADD COLUMN "passwordHash" TEXT;
UPDATE "AdminAccount" SET "passwordHash" = "passwordHash_legacy";
ALTER TABLE "AdminAccount" DROP COLUMN "passwordHash_legacy";
ALTER TABLE "AdminAccount" ADD COLUMN "email" TEXT;
ALTER TABLE "AdminAccount" ADD COLUMN "displayName" TEXT;
ALTER TABLE "AdminAccount" ADD COLUMN "avatarUrl" TEXT;
CREATE UNIQUE INDEX "AdminAccount_email_key" ON "AdminAccount"("email");

CREATE TABLE "AuthIdentity" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "adminAccountId" INTEGER NOT NULL,
    "provider" TEXT NOT NULL,
    "providerUserId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "AuthIdentity_adminAccountId_fkey"
      FOREIGN KEY ("adminAccountId") REFERENCES "AdminAccount" ("id")
      ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "AuthIdentity_provider_providerUserId_key"
  ON "AuthIdentity"("provider", "providerUserId");
CREATE INDEX "AuthIdentity_adminAccountId_idx" ON "AuthIdentity"("adminAccountId");

CREATE TABLE "MasjidInvite" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "masjidId" INTEGER NOT NULL,
    "email" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "invitedBy" INTEGER NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "acceptedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MasjidInvite_masjidId_fkey"
      FOREIGN KEY ("masjidId") REFERENCES "Masjid" ("id")
      ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MasjidInvite_invitedBy_fkey"
      FOREIGN KEY ("invitedBy") REFERENCES "AdminAccount" ("id")
      ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "MasjidInvite_tokenHash_key" ON "MasjidInvite"("tokenHash");
CREATE INDEX "MasjidInvite_masjidId_email_idx" ON "MasjidInvite"("masjidId", "email");
