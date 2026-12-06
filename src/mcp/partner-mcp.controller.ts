import {
  BadRequestException,
  Controller,
  Get,
  Headers,
  NotFoundException,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AdminSessionGuard } from '../auth/admin-session.guard';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { ROLE_PERMISSIONS } from '../auth/permissions';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { PrismaService } from '../prisma/prisma.service';
import { ADMIN_LIMIT_PER_MIN } from '../throttle/throttle.config';
import {
  buildPartnerClaudeProjectPrompt,
  CLAUDE_PROJECT_SYSTEM_PROMPT,
  getPromptCatalogForPrincipal,
  getToolCatalogForPrincipal,
} from './mcp-instructions';
import {
  MCP_PARTNER_SCOPE,
  MCP_SUPERADMIN_SCOPE,
  resolvePublicOrigin,
} from './mcp-oauth.service';
import type { McpPrincipal, PartnerMcpRole } from './mcp.types';

const PARTNER_ROLES = new Set<string>([
  'MASJID_OWNER',
  'MASJID_ADMIN',
  'MASJID_EDITOR',
]);

@Controller('api/v1/partner/admin/mcp')
@UseGuards(AdminSessionGuard, RolesGuard)
@Roles('PLATFORM_ADMIN', 'MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR')
export class PartnerMcpController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('setup')
  async getSetupInfo(
    @Req() req: AuthenticatedRequest,
    @Headers('x-masjid-id') xMasjidIdHeader?: string,
  ) {
    const principal = req.principal!;
    const isPartner = PARTNER_ROLES.has(principal.role);

    let masjidId: number;
    if (isPartner) {
      if (!principal.masjidId) {
        throw new BadRequestException(
          'Partner account has no associated masjid',
        );
      }
      masjidId = principal.masjidId;
    } else if (xMasjidIdHeader !== undefined && xMasjidIdHeader !== '') {
      if (!/^\d+$/.test(xMasjidIdHeader) || Number(xMasjidIdHeader) <= 0) {
        throw new BadRequestException('x-masjid-id must be a positive integer');
      }
      masjidId = Number(xMasjidIdHeader);
    } else {
      masjidId = 1;
    }

    const masjid = await this.prisma.masjid.findUnique({
      where: { id: masjidId },
      select: {
        id: true,
        slug: true,
        name: true,
        timezone: true,
        status: true,
      },
    });
    if (!masjid) {
      throw new NotFoundException(`Masjid #${masjidId} not found`);
    }

    const scope = isPartner ? MCP_PARTNER_SCOPE : MCP_SUPERADMIN_SCOPE;

    const catalogPrincipal: McpPrincipal = isPartner
      ? {
          kind: 'partner',
          authMethod: 'oauth',
          actorId: principal.actorId,
          actorRole: principal.role as PartnerMcpRole,
          email: principal.email,
          masjidId: masjid.id,
          masjidName: masjid.name,
          masjidSlug: masjid.slug,
          masjidTimezone: masjid.timezone,
          masjidStatus: masjid.status,
          permissions:
            ROLE_PERMISSIONS[principal.role as keyof typeof ROLE_PERMISSIONS] ??
            [],
          scope: 'mcp:partner',
        }
      : {
          kind: 'superadmin',
          authMethod: 'oauth',
          actorId: principal.actorId,
          actorRole: 'PLATFORM_ADMIN',
          email: principal.email,
          masjidId: 1,
          scope: 'mcp:superadmin',
        };

    const allTools = getToolCatalogForPrincipal(catalogPrincipal);
    const readTools = allTools.filter((t) => t.access === 'read');
    const writeTools = allTools.filter((t) => t.access === 'write');
    const prompts = getPromptCatalogForPrincipal(catalogPrincipal);

    const apiBaseUrl = resolvePublicOrigin(req);

    return {
      endpointPath: '/api/v1/mcp',
      transport: 'streamable-http',
      authMethod: 'oauth2',
      scope,
      rateLimitPerMin: ADMIN_LIMIT_PER_MIN,
      masjid: {
        id: masjid.id,
        slug: masjid.slug,
        name: masjid.name,
        timezone: masjid.timezone,
        status: masjid.status,
      },
      readTools,
      writeTools,
      prompts,
      setupGuides: {
        connectorUrl: `${apiBaseUrl}/api/v1/mcp`,
        claudeCodeCommand: `claude mcp add --transport http iqama-engine ${apiBaseUrl}/api/v1/mcp`,
        claudeProjectName: `${masjid.name} Schedule`,
        claudeProjectSystemPrompt: isPartner
          ? buildPartnerClaudeProjectPrompt(masjid.name, masjid.timezone)
          : CLAUDE_PROJECT_SYSTEM_PROMPT,
      },
    };
  }
}
