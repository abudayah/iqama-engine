ALTER TABLE "AdminAccount" ADD COLUMN "emailVerified" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "AdminAccount" ADD COLUMN "emailVerificationCodeHash" TEXT;
ALTER TABLE "AdminAccount" ADD COLUMN "emailVerificationExpiresAt" DATETIME;
