import type { Permission } from '../auth/permissions';

export type PartnerMcpRole = 'MASJID_OWNER' | 'MASJID_ADMIN' | 'MASJID_EDITOR';

export type McpPrincipal =
  | {
      kind: 'superadmin';
      authMethod: 'static-token' | 'oauth';
      actorId: number | null;
      actorRole: 'PLATFORM_ADMIN' | 'MCP_SUPERADMIN';
      email: string | null;
      masjidId: 1;
      scope: 'mcp:superadmin';
    }
  | {
      kind: 'partner';
      authMethod: 'oauth';
      actorId: number;
      actorRole: PartnerMcpRole;
      email: string;
      masjidId: number;
      masjidName: string;
      masjidSlug: string;
      masjidTimezone: string;
      masjidStatus: string;
      permissions: readonly Permission[];
      scope: 'mcp:partner';
    };

export type McpAuthenticatedRequest = import('express').Request & {
  mcpPrincipal?: McpPrincipal;
};
