import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'crypto';
import type { Request } from 'express';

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
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const { status } = getMcpTokenConfigStatus(this.configService);

    if (status === 'unconfigured') {
      throw new UnauthorizedException(
        'MCP superadmin token is not configured on the server',
      );
    }
    if (status === 'too_short') {
      throw new UnauthorizedException(
        `MCP superadmin token must be at least ${MIN_MCP_TOKEN_LENGTH} characters`,
      );
    }
    if (status === 'matches_admin_password') {
      throw new UnauthorizedException(
        'MCP superadmin token must be distinct from ADMIN_PASSWORD',
      );
    }

    const configuredToken =
      this.configService.get<string>('MCP_SUPERADMIN_TOKEN') ??
      this.configService.get<string>('app.mcpSuperadminToken');
    const incomingToken = extractIncomingToken(request);

    if (!incomingToken) {
      throw new UnauthorizedException('MCP authentication token is required');
    }

    if (!configuredToken || !safeCompare(incomingToken, configuredToken)) {
      throw new UnauthorizedException('Invalid MCP authentication token');
    }

    return true;
  }
}
