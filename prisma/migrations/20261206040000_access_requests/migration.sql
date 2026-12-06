-- Additive access request workflow for self-registered users requesting masjid assignment.
CREATE TABLE "AccessRequest" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "adminAccountId" INTEGER NOT NULL,
    "requestedMasjidId" INTEGER,
    "requestedMasjidName" TEXT,
    "message" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "reviewedBy" INTEGER,
    "reviewedAt" DATETIME,
    "reviewNote" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "AccessRequest_adminAccountId_fkey"
      FOREIGN KEY ("adminAccountId") REFERENCES "AdminAccount" ("id")
      ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AccessRequest_requestedMasjidId_fkey"
      FOREIGN KEY ("requestedMasjidId") REFERENCES "Masjid" ("id")
      ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "AccessRequest_adminAccountId_key" ON "AccessRequest"("adminAccountId");
CREATE INDEX "AccessRequest_status_createdAt_idx" ON "AccessRequest"("status", "createdAt");
CREATE INDEX "AccessRequest_requestedMasjidId_idx" ON "AccessRequest"("requestedMasjidId");
