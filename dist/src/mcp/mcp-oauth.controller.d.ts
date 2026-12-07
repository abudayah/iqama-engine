import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { McpOAuthService } from './mcp-oauth.service';
declare class ApproveMcpOAuthDto {
    client_id: string;
    redirect_uri: string;
    code_challenge: string;
    code_challenge_method: string;
    state?: string;
    scope?: string;
    resource?: string;
}
declare class RevokeMcpOAuthDto {
    token?: string;
}
export declare class McpOAuthController {
    private readonly oauth;
    constructor(oauth: McpOAuthService);
    authServerMetadata(req: Request, res: Response): {
        issuer: string;
        authorization_endpoint: string;
        token_endpoint: string;
        registration_endpoint: string;
        revocation_endpoint: string;
        response_types_supported: string[];
        grant_types_supported: string[];
        code_challenge_methods_supported: string[];
        token_endpoint_auth_methods_supported: string[];
        scopes_supported: string[];
    };
    openIdConfig(req: Request, res: Response): {
        issuer: string;
        authorization_endpoint: string;
        token_endpoint: string;
        registration_endpoint: string;
        revocation_endpoint: string;
        response_types_supported: string[];
        grant_types_supported: string[];
        code_challenge_methods_supported: string[];
        token_endpoint_auth_methods_supported: string[];
        scopes_supported: string[];
    };
    register(body: Record<string, unknown>): Promise<{
        client_id: string;
        client_secret?: string | undefined;
        client_name: string;
        redirect_uris: string[];
        grant_types: string[];
        response_types: string[];
        token_endpoint_auth_method: string;
        client_id_issued_at: number;
    }>;
    authorize(query: Record<string, string | undefined>, req: Request, res: Response): Promise<void>;
    authorizeInfo(query: Record<string, string | undefined>, req: AuthenticatedRequest): Promise<{
        clientId: string;
        clientName: string;
        redirectOrigin: string;
        scope: "mcp:partner" | "mcp:superadmin";
        role: string;
        masjid: {
            id: number;
            slug: string;
            name: string;
            timezone: string;
            status: string;
        };
    }>;
    approve(dto: ApproveMcpOAuthDto, req: AuthenticatedRequest): Promise<{
        redirectUrl: string;
    }>;
    token(body: Record<string, string | undefined>, req: Request): Promise<{
        access_token: string;
        token_type: string;
        expires_in: number;
        refresh_token: string;
        scope: "mcp:partner" | "mcp:superadmin";
    }>;
    revoke(dto: RevokeMcpOAuthDto): Promise<{
        revoked: boolean;
    }>;
    listConnections(req: AuthenticatedRequest): Promise<{
        connections: {
            id: number;
            clientId: string;
            clientName: string;
            scope: string;
            createdAt: Date;
            lastUsedAt: Date | null;
            refreshExpiresAt: Date;
        }[];
    }>;
    revokeConnection(tokenId: number, req: AuthenticatedRequest): Promise<{
        revoked: boolean;
    }>;
}
export declare class McpDiscoveryController {
    private readonly oauth;
    constructor(oauth: McpOAuthService);
    protectedResourceNested(req: Request, res: Response): {
        resource: string;
        authorization_servers: string[];
        bearer_methods_supported: string[];
        scopes_supported: string[];
    };
    protectedResourceRoot(req: Request, res: Response): {
        resource: string;
        authorization_servers: string[];
        bearer_methods_supported: string[];
        scopes_supported: string[];
    };
    protectedResourcePath(req: Request, res: Response): {
        resource: string;
        authorization_servers: string[];
        bearer_methods_supported: string[];
        scopes_supported: string[];
    };
    authServerRoot(req: Request, res: Response): {
        issuer: string;
        authorization_endpoint: string;
        token_endpoint: string;
        registration_endpoint: string;
        revocation_endpoint: string;
        response_types_supported: string[];
        grant_types_supported: string[];
        code_challenge_methods_supported: string[];
        token_endpoint_auth_methods_supported: string[];
        scopes_supported: string[];
    };
    authServerPath(req: Request, res: Response): {
        issuer: string;
        authorization_endpoint: string;
        token_endpoint: string;
        registration_endpoint: string;
        revocation_endpoint: string;
        response_types_supported: string[];
        grant_types_supported: string[];
        code_challenge_methods_supported: string[];
        token_endpoint_auth_methods_supported: string[];
        scopes_supported: string[];
    };
}
export {};
