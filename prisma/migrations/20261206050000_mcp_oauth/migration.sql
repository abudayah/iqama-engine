-- Additive OAuth 2.1 tables for Claude.ai / Remote MCP connectors.
CREATE TABLE "McpOAuthClient" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "clientId" TEXT NOT NULL,
    "clientName" TEXT NOT NULL,
    "redirectUris" TEXT NOT NULL,
    "grantTypes" TEXT NOT NULL,
    "tokenEndpointAuthMethod" TEXT NOT NULL DEFAULT 'none',
    "clientSecretHash" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "McpOAuthClient_clientId_key" ON "McpOAuthClient"("clientId");

CREATE TABLE "McpOAuthCode" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "codeHash" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "adminAccountId" INTEGER NOT NULL,
    "redirectUri" TEXT NOT NULL,
    "codeChallenge" TEXT NOT NULL,
    "codeChallengeMethod" TEXT NOT NULL DEFAULT 'S256',
    "scope" TEXT NOT NULL DEFAULT 'mcp:superadmin',
    "resource" TEXT,
    "expiresAt" DATETIME NOT NULL,
    "usedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "McpOAuthCode_clientId_fkey"
      FOREIGN KEY ("clientId") REFERENCES "McpOAuthClient" ("clientId")
      ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "McpOAuthCode_adminAccountId_fkey"
      FOREIGN KEY ("adminAccountId") REFERENCES "AdminAccount" ("id")
      ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "McpOAuthCode_codeHash_key" ON "McpOAuthCode"("codeHash");
CREATE INDEX "McpOAuthCode_clientId_idx" ON "McpOAuthCode"("clientId");
CREATE INDEX "McpOAuthCode_adminAccountId_idx" ON "McpOAuthCode"("adminAccountId");
CREATE INDEX "McpOAuthCode_expiresAt_idx" ON "McpOAuthCode"("expiresAt");

CREATE TABLE "McpOAuthToken" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "accessTokenHash" TEXT NOT NULL,
    "refreshTokenHash" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "adminAccountId" INTEGER NOT NULL,
    "scope" TEXT NOT NULL DEFAULT 'mcp:superadmin',
    "accessExpiresAt" DATETIME NOT NULL,
    "refreshExpiresAt" DATETIME NOT NULL,
    "revokedAt" DATETIME,
    "lastUsedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "McpOAuthToken_clientId_fkey"
      FOREIGN KEY ("clientId") REFERENCES "McpOAuthClient" ("clientId")
      ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "McpOAuthToken_adminAccountId_fkey"
      FOREIGN KEY ("adminAccountId") REFERENCES "AdminAccount" ("id")
      ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "McpOAuthToken_accessTokenHash_key" ON "McpOAuthToken"("accessTokenHash");
CREATE UNIQUE INDEX "McpOAuthToken_refreshTokenHash_key" ON "McpOAuthToken"("refreshTokenHash");
CREATE INDEX "McpOAuthToken_clientId_idx" ON "McpOAuthToken"("clientId");
CREATE INDEX "McpOAuthToken_adminAccountId_revokedAt_idx" ON "McpOAuthToken"("adminAccountId", "revokedAt");
CREATE INDEX "McpOAuthToken_accessExpiresAt_idx" ON "McpOAuthToken"("accessExpiresAt");
