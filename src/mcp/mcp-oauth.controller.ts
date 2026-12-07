import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsOptional, IsString } from 'class-validator';
import type { Request, Response } from 'express';
import { AdminSessionGuard } from '../auth/admin-session.guard';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import {
  McpOAuthService,
  resolveFrontendOrigin,
  resolvePublicOrigin,
} from './mcp-oauth.service';

class ApproveMcpOAuthDto {
  @IsString() client_id!: string;
  @IsString() redirect_uri!: string;
  @IsString() code_challenge!: string;
  @IsString() code_challenge_method!: string;
  @IsOptional() @IsString() state?: string;
  @IsOptional() @IsString() scope?: string;
  @IsOptional() @IsString() resource?: string;
}

class RevokeMcpOAuthDto {
  @IsOptional() @IsString() token?: string;
}

@Controller('api/v1/mcp/oauth')
export class McpOAuthController {
  constructor(private readonly oauth: McpOAuthService) {}

  @Get('.well-known/oauth-authorization-server')
  authServerMetadata(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    return this.oauth.getAuthorizationServerMetadata(resolvePublicOrigin(req));
  }

  @Get('.well-known/openid-configuration')
  openIdConfig(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    return this.oauth.getAuthorizationServerMetadata(resolvePublicOrigin(req));
  }

  @Post('register')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.CREATED)
  register(@Body() body: Record<string, unknown>) {
    return this.oauth.registerClient(
      body as Parameters<McpOAuthService['registerClient']>[0],
    );
  }

  @Get('authorize')
  async authorize(
    @Query() query: Record<string, string | undefined>,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const validated = await this.oauth.validateAuthorizeParams(query);
    const frontendOrigin = resolveFrontendOrigin(req);
    const consentUrl = new URL('/admin/mcp-authorize', frontendOrigin);
    consentUrl.searchParams.set('client_id', validated.clientId);
    consentUrl.searchParams.set('redirect_uri', validated.redirectUri);
    consentUrl.searchParams.set('code_challenge', validated.codeChallenge);
    consentUrl.searchParams.set(
      'code_challenge_method',
      validated.codeChallengeMethod,
    );
    if (validated.state) consentUrl.searchParams.set('state', validated.state);
    if (validated.scope) consentUrl.searchParams.set('scope', validated.scope);
    if (validated.resource) {
      consentUrl.searchParams.set('resource', validated.resource);
    }
    res.redirect(HttpStatus.FOUND, consentUrl.toString());
  }

  @Get('authorize/info')
  @UseGuards(AdminSessionGuard, RolesGuard)
  @Roles('PLATFORM_ADMIN', 'MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR')
  async authorizeInfo(
    @Query() query: Record<string, string | undefined>,
    @Req() req: AuthenticatedRequest,
  ) {
    const principal = req.principal;
    if (!principal) {
      throw new ForbiddenException('Not authenticated');
    }
    return this.oauth.getAuthorizeInfo(query, principal.actorId);
  }

  @Post('approve')
  @UseGuards(AdminSessionGuard, RolesGuard)
  @Roles('PLATFORM_ADMIN', 'MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR')
  @Throttle({ admin: { limit: 15, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  approve(@Body() dto: ApproveMcpOAuthDto, @Req() req: AuthenticatedRequest) {
    return this.oauth.approveAuthorization(dto, req.principal!.actorId);
  }

  @Post('token')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  token(@Body() body: Record<string, string | undefined>, @Req() req: Request) {
    const merged: Record<string, string | undefined> = { ...body };
    const authHeader = req.headers['authorization'];
    if (typeof authHeader === 'string' && /^basic\s+/i.test(authHeader)) {
      const decoded = Buffer.from(
        authHeader.replace(/^basic\s+/i, '').trim(),
        'base64',
      ).toString('utf8');
      const sep = decoded.indexOf(':');
      if (sep > 0) {
        if (!merged.client_id) merged.client_id = decoded.slice(0, sep);
        if (!merged.client_secret) {
          merged.client_secret = decoded.slice(sep + 1);
        }
      }
    }
    return this.oauth.exchangeToken(merged);
  }

  @Post('revoke')
  @HttpCode(HttpStatus.OK)
  async revoke(@Body() dto: RevokeMcpOAuthDto) {
    await this.oauth.revokeToken(dto.token);
    return { revoked: true };
  }

  @Get('connections')
  @UseGuards(AdminSessionGuard, RolesGuard)
  @Roles('PLATFORM_ADMIN', 'MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR')
  async listConnections(@Req() req: AuthenticatedRequest) {
    const actorId = req.principal!.actorId;
    const connections = await this.oauth.listConnections(actorId);
    return { connections };
  }

  @Post('connections/:id/revoke')
  @UseGuards(AdminSessionGuard, RolesGuard)
  @Roles('PLATFORM_ADMIN', 'MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR')
  @HttpCode(HttpStatus.OK)
  async revokeConnection(
    @Param('id', ParseIntPipe) tokenId: number,
    @Req() req: AuthenticatedRequest,
  ) {
    const principal = req.principal!;
    try {
      await this.oauth.revokeConnection(
        tokenId,
        principal.actorId,
        principal.role,
        principal.masjidId ?? null,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('not found')) {
        throw new NotFoundException('Connection not found or already revoked');
      }
      throw err;
    }
    return { revoked: true };
  }
}

@Controller()
export class McpDiscoveryController {
  constructor(private readonly oauth: McpOAuthService) {}

  @Get('api/v1/mcp/.well-known/oauth-protected-resource')
  protectedResourceNested(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    return this.oauth.getProtectedResourceMetadata(resolvePublicOrigin(req));
  }

  @Get('.well-known/oauth-protected-resource')
  protectedResourceRoot(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    return this.oauth.getProtectedResourceMetadata(resolvePublicOrigin(req));
  }

  @Get('.well-known/oauth-protected-resource/api/v1/mcp')
  protectedResourcePath(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    return this.oauth.getProtectedResourceMetadata(resolvePublicOrigin(req));
  }

  @Get('.well-known/oauth-authorization-server')
  authServerRoot(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    return this.oauth.getAuthorizationServerMetadata(resolvePublicOrigin(req));
  }

  @Get('.well-known/oauth-authorization-server/api/v1/mcp/oauth')
  authServerPath(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    return this.oauth.getAuthorizationServerMetadata(resolvePublicOrigin(req));
  }
}
