import { Controller, Get, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AdminSessionGuard } from '../auth/admin-session.guard';
import { Permissions } from '../auth/permissions.decorator';
import { PermissionsGuard } from '../auth/permissions.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ADMIN_LIMIT_PER_MIN } from '../throttle/throttle.config';
import {
  getMcpTokenConfigStatus,
  MIN_MCP_TOKEN_LENGTH,
} from './mcp-auth.guard';
import {
  CLAUDE_PROJECT_SYSTEM_PROMPT,
  MCP_PROMPT_CATALOG,
  MCP_TOOL_CATALOG,
} from './mcp-instructions';

@Controller('api/v1/platform/mcp')
@UseGuards(AdminSessionGuard, RolesGuard, PermissionsGuard)
@Roles('PLATFORM_ADMIN')
@Permissions('platform:masjids:manage')
export class PlatformMcpController {
  constructor(private readonly configService: ConfigService) {}

  @Get('setup')
  getSetupInfo() {
    const { configured, status } = getMcpTokenConfigStatus(this.configService);

    return {
      configured,
      tokenStatus: status,
      endpointPath: '/api/v1/mcp',
      transport: 'streamable-http',
      authMethods: [
        'Authorization: Bearer <MCP_SUPERADMIN_TOKEN>',
        'x-api-key: <MCP_SUPERADMIN_TOKEN>',
      ],
      rateLimitPerMin: ADMIN_LIMIT_PER_MIN,
      writeTenantScope: {
        masjidId: 1,
        name: 'Masjid al-Hidayah',
      },
      readTools: MCP_TOOL_CATALOG.filter((t) => t.access === 'read'),
      writeTools: MCP_TOOL_CATALOG.filter((t) => t.access === 'write'),
      prompts: MCP_PROMPT_CATALOG,
      setupGuides: {
        envVarName: 'MCP_SUPERADMIN_TOKEN',
        minTokenLength: MIN_MCP_TOKEN_LENGTH,
        tokenGenerationCommand: 'openssl rand -hex 32',
        claudeCodeCommand:
          'claude mcp add --transport http iqama-engine <API_BASE_URL>/api/v1/mcp --header "Authorization: Bearer <MCP_SUPERADMIN_TOKEN>"',
        claudeDesktopConfig: {
          mcpServers: {
            'iqama-engine': {
              command: 'npx',
              args: [
                '-y',
                'mcp-remote',
                '<API_BASE_URL>/api/v1/mcp',
                '--header',
                'Authorization: Bearer <MCP_SUPERADMIN_TOKEN>',
              ],
            },
          },
        },
        claudeProjectName: 'Masjid al-Hidayah Schedule',
        claudeProjectSystemPrompt: CLAUDE_PROJECT_SYSTEM_PROMPT,
      },
    };
  }
}
