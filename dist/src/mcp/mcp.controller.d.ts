import type { Response } from 'express';
import { McpToolsService } from './mcp-tools.service';
import type { McpAuthenticatedRequest } from './mcp.types';
export declare class McpController {
    private readonly mcpTools;
    constructor(mcpTools: McpToolsService);
    handlePost(req: McpAuthenticatedRequest, res: Response): Promise<void>;
    handleGet(res: Response): void;
    handleDelete(res: Response): void;
}
