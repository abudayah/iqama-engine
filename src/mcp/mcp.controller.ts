import {
  Controller,
  Delete,
  Get,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { Request, Response } from 'express';
import { McpAuthGuard } from './mcp-auth.guard';
import { McpToolsService } from './mcp-tools.service';
import type { McpAuthenticatedRequest } from './mcp.types';

@Controller('api/v1/mcp')
@UseGuards(McpAuthGuard)
export class McpController {
  constructor(private readonly mcpTools: McpToolsService) {}

  @Post()
  async handlePost(
    @Req() req: McpAuthenticatedRequest,
    @Res() res: Response,
  ): Promise<void> {
    const principal = req.mcpPrincipal;
    if (!principal) {
      throw new UnauthorizedException(
        'MCP authentication principal is missing',
      );
    }
    const server = this.mcpTools.createServer(principal);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });

    res.on('close', () => {
      void transport.close().catch(() => undefined);
      void server.close().catch(() => undefined);
    });

    try {
      await server.connect(transport);
      await transport.handleRequest(
        req as unknown as Request,
        res,
        (req as unknown as Request).body,
      );
    } catch (err) {
      void transport.close().catch(() => undefined);
      void server.close().catch(() => undefined);
      if (!res.headersSent) {
        res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
          jsonrpc: '2.0',
          error: {
            code: -32603,
            message:
              err instanceof Error ? err.message : 'Internal server error',
          },
          id: null,
        });
      }
    }
  }

  @Get()
  handleGet(@Res() res: Response): void {
    res.setHeader('Allow', 'POST');
    res.status(HttpStatus.METHOD_NOT_ALLOWED).json({
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message: 'Method Not Allowed. Use POST /api/v1/mcp.',
      },
      id: null,
    });
  }

  @Delete()
  handleDelete(@Res() res: Response): void {
    res.setHeader('Allow', 'POST');
    res.status(HttpStatus.METHOD_NOT_ALLOWED).json({
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message: 'Method Not Allowed. Use POST /api/v1/mcp.',
      },
      id: null,
    });
  }
}
