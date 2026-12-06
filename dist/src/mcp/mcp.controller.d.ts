import type { Request, Response } from 'express';
import { McpToolsService } from './mcp-tools.service';
export declare class McpController {
    private readonly mcpTools;
    constructor(mcpTools: McpToolsService);
    handlePost(req: Request, res: Response): Promise<void>;
    handleGet(res: Response): void;
    handleDelete(res: Response): void;
}
