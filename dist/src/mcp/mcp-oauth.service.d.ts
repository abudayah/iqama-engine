import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
export declare const MCP_OAUTH_SCOPE = "mcp:superadmin";
export declare function resolvePublicOrigin(req: Request): string;
export declare function resolveFrontendOrigin(req: Request): string;
export declare function isAllowedRedirectUri(uri: string): boolean;
export declare function redirectUriMatches(registeredUris: string[], candidate: string): boolean;
export declare class McpOAuthService {
    private readonly prisma;
    constructor(prisma: PrismaService);
    getProtectedResourceMetadata(origin: string): {
        resource: string;
        authorization_servers: string[];
        bearer_methods_supported: string[];
        scopes_supported: string[];
    };
    getAuthorizationServerMetadata(origin: string): {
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
    registerClient(input: {
        client_name?: string;
        redirect_uris?: string[];
        grant_types?: string[];
        response_types?: string[];
        token_endpoint_auth_method?: string;
    }): Promise<{
        client_id: string;
        client_secret?: string | undefined;
        client_name: string;
        redirect_uris: string[];
        grant_types: string[];
        response_types: string[];
        token_endpoint_auth_method: string;
        client_id_issued_at: number;
    }>;
    validateAuthorizeParams(params: {
        response_type?: string;
        client_id?: string;
        redirect_uri?: string;
        code_challenge?: string;
        code_challenge_method?: string;
        state?: string;
        scope?: string;
        resource?: string;
    }): Promise<{
        clientId: string;
        clientName: string;
        redirectUri: string;
        redirectOrigin: string;
        codeChallenge: string;
        codeChallengeMethod: 'S256';
        state: string | undefined;
        scope: string;
        resource: string | undefined;
    }>;
    approveAuthorization(params: {
        client_id: string;
        redirect_uri: string;
        code_challenge: string;
        code_challenge_method: string;
        state?: string;
        scope?: string;
        resource?: string;
    }, adminAccountId: number): Promise<{
        redirectUrl: string;
    }>;
    exchangeToken(body: {
        grant_type?: string;
        code?: string;
        redirect_uri?: string;
        client_id?: string;
        client_secret?: string;
        code_verifier?: string;
        refresh_token?: string;
    }): Promise<{
        access_token: string;
        token_type: string;
        expires_in: number;
        refresh_token: string;
        scope: string;
    }>;
    private verifyClientSecretIfRequired;
    private exchangeAuthorizationCode;
    private exchangeRefreshToken;
    revokeToken(rawToken?: string): Promise<void>;
    verifyAccessToken(rawToken: string): Promise<{
        adminAccountId: number;
        email: string;
        clientId: string;
        scope: string;
    } | null>;
}
