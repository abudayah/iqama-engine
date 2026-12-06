import { CanActivate, ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
export declare const MIN_MCP_TOKEN_LENGTH = 32;
export type McpConfigStatus = 'ready' | 'unconfigured' | 'too_short' | 'matches_admin_password';
export declare function getMcpTokenConfigStatus(configService: ConfigService): {
    configured: boolean;
    status: McpConfigStatus;
};
export declare class McpAuthGuard implements CanActivate {
    private readonly configService;
    constructor(configService: ConfigService);
    canActivate(context: ExecutionContext): boolean;
}
