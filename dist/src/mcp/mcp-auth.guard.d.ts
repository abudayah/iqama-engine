import { CanActivate, ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { McpOAuthService } from './mcp-oauth.service';
export declare const MIN_MCP_TOKEN_LENGTH = 32;
export type McpConfigStatus = 'ready' | 'unconfigured' | 'too_short' | 'matches_admin_password';
export declare function getMcpTokenConfigStatus(configService: ConfigService): {
    configured: boolean;
    status: McpConfigStatus;
};
export declare class McpAuthGuard implements CanActivate {
    private readonly configService;
    private readonly oauthService?;
    constructor(configService: ConfigService, oauthService?: McpOAuthService | undefined);
    private rejectWithChallenge;
    canActivate(context: ExecutionContext): Promise<boolean>;
}
