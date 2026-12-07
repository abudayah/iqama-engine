import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'crypto';
import type { Request, Response } from 'express';
import { McpOAuthService, resolvePublicOrigin } from './mcp-oauth.service';
import type { McpAuthenticatedRequest, McpPrincipal } from './mcp.types';

export const MIN_MCP_TOKEN_LENGTH = 32;

export type McpConfigStatus =
  'ready' | 'unconfigured' | 'too_short' | 'matches_admin_password';

/**
 * Hash both values to a fixed-length SHA-256 digest before comparing with
 * timingSafeEqual so buffer lengths never leak or throw.
 */
function safeCompare(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb);
}

function firstHeaderValue(
  header: string | string[] | undefined,
): string | undefined {
  if (typeof header === 'string') return header;
  if (Array.isArray(header) && header.length > 0) {
    return typeof header[0] === 'string' ? header[0] : undefined;
  }
  return undefined;
}

function extractIncomingToken(request: Request): string | undefined {
  const authHeader = firstHeaderValue(request.headers['authorization']);
  if (authHeader) {
    const match = /^\s*bearer\s+(.+?)\s*$/i.exec(authHeader);
    if (match?.[1]) {
      return match[1];
    }
  }

  const apiKeyHeader = firstHeaderValue(request.headers['x-api-key']);
  if (apiKeyHeader && apiKeyHeader.trim().length > 0) {
    return apiKeyHeader.trim();
  }

  return undefined;
}

export function getMcpTokenConfigStatus(configService: ConfigService): {
  configured: boolean;
  status: McpConfigStatus;
} {
  const token =
    configService.get<string>('MCP_SUPERADMIN_TOKEN') ??
    configService.get<string>('app.mcpSuperadminToken');
  if (!token || token.length === 0) {
    return { configured: false, status: 'unconfigured' };
  }
  if (token.length < MIN_MCP_TOKEN_LENGTH) {
    return { configured: false, status: 'too_short' };
  }
  const adminPassword = configService.get<string>('ADMIN_PASSWORD');
  if (adminPassword && safeCompare(token, adminPassword)) {
    return { configured: false, status: 'matches_admin_password' };
  }
  return { configured: true, status: 'ready' };
}

@Injectable()
export class McpAuthGuard implements CanActivate {
  constructor(
    private readonly configService: ConfigService,
    @Optional() private readonly oauthService?: McpOAuthService,
  ) {}

  private rejectWithChallenge(
    request: Request,
    response: Response | undefined,
    message: string,
  ): never {
    if (response && typeof response.setHeader === 'function') {
      const origin = resolvePublicOrigin(request);
      response.setHeader(
        'WWW-Authenticate',
        `Bearer realm="iqama-engine", resource_metadata="${origin}/api/v1/mcp/.well-known/oauth-protected-resource"`,
      );
    }
    throw new UnauthorizedException(message);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const request = http.getRequest<McpAuthenticatedRequest>();
    const response =
      typeof http.getResponse === 'function'
        ? http.getResponse<Response>()
        : undefined;
    const { status } = getMcpTokenConfigStatus(this.configService);
    const incomingToken = extractIncomingToken(request);

    if (!incomingToken) {
      if (!this.oauthService) {
        if (status === 'unconfigured') {
          this.rejectWithChallenge(
            request,
            response,
            'MCP superadmin token is not configured on the server',
          );
        }
        if (status === 'too_short') {
          this.rejectWithChallenge(
            request,
            response,
            `MCP superadmin token must be at least ${MIN_MCP_TOKEN_LENGTH} characters`,
          );
        }
        if (status === 'matches_admin_password') {
          this.rejectWithChallenge(
            request,
            response,
            'MCP superadmin token must be distinct from ADMIN_PASSWORD',
          );
        }
      }
      this.rejectWithChallenge(
        request,
        response,
        'MCP authentication token is required',
      );
    }

    // 1. Static MCP_SUPERADMIN_TOKEN (Claude Code / mcp-remote)
    if (status === 'ready') {
      const configuredToken =
        this.configService.get<string>('MCP_SUPERADMIN_TOKEN') ??
        this.configService.get<string>('app.mcpSuperadminToken');
      if (configuredToken && safeCompare(incomingToken, configuredToken)) {
        const principal: McpPrincipal = {
          kind: 'superadmin',
          authMethod: 'static-token',
          actorId: null,
          actorRole: 'MCP_SUPERADMIN',
          email: null,
          masjidId: 1,
          scope: 'mcp:superadmin',
        };
        (request as McpAuthenticatedRequest).mcpPrincipal = principal;
        return true;
      }
    }

    // 2. OAuth 2.1 Bearer access token (Claude.ai Web / Mobile / Desktop)
    if (this.oauthService) {
      const principal =
        await this.oauthService.verifyAccessToken(incomingToken);
      if (principal) {
        (request as McpAuthenticatedRequest).mcpPrincipal = principal;
        return true;
      }
    } else {
      if (status === 'unconfigured') {
        this.rejectWithChallenge(
          request,
          response,
          'MCP superadmin token is not configured on the server',
        );
      }
      if (status === 'too_short') {
        this.rejectWithChallenge(
          request,
          response,
          `MCP superadmin token must be at least ${MIN_MCP_TOKEN_LENGTH} characters`,
        );
      }
      if (status === 'matches_admin_password') {
        this.rejectWithChallenge(
          request,
          response,
          'MCP superadmin token must be distinct from ADMIN_PASSWORD',
        );
      }
    }

    this.rejectWithChallenge(
      request,
      response,
      'Invalid MCP authentication token',
    );
  }
}
