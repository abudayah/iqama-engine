-- CreateIndex
CREATE UNIQUE INDEX "AuthIdentity_adminAccountId_provider_key" ON "AuthIdentity"("adminAccountId", "provider");
