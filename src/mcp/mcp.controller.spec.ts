import { UnauthorizedException } from '@nestjs/common';
import { PassThrough } from 'stream';
import { describe, expect, it, vi } from 'vitest';
import { McpController } from './mcp.controller';
import { McpToolsService } from './mcp-tools.service';
import type { McpPrincipal } from './mcp.types';

const SUPERADMIN_PRINCIPAL: McpPrincipal = {
  kind: 'superadmin',
  authMethod: 'static-token',
  actorId: null,
  actorRole: 'MCP_SUPERADMIN',
  email: null,
  masjidId: 1,
  scope: 'mcp:superadmin',
};

function createMockReqRes(
  body: unknown,
  principal: McpPrincipal | null = SUPERADMIN_PRINCIPAL,
) {
  const req: any = new PassThrough();
  req.method = 'POST';
  req.url = '/api/v1/mcp';
  req.mcpPrincipal = principal ?? undefined;
  req.headers = {
    host: 'localhost',
    accept: 'application/json, text/event-stream',
    'content-type': 'application/json',
  };
  req.rawHeaders = [
    'Host',
    'localhost',
    'Accept',
    'application/json, text/event-stream',
    'Content-Type',
    'application/json',
  ];
  req.body = body;
  req.end();

  const headers = new Map<string, string>();
  let statusCode = 200;
  let responseBody = '';

  const res: any = new PassThrough();
  res.headersSent = false;
  res.statusCode = 200;
  res.setHeader = vi.fn((k: string, v: string | string[]) => {
    headers.set(k.toLowerCase(), Array.isArray(v) ? v.join(', ') : String(v));
    return res;
  });
  res.getHeader = vi.fn((k: string) => headers.get(k.toLowerCase()));
  res.removeHeader = vi.fn((k: string) => {
    headers.delete(k.toLowerCase());
  });
  res.writeHead = vi.fn((code: number, hdrs?: Record<string, string>) => {
    statusCode = code;
    res.statusCode = code;
    res.headersSent = true;
    if (hdrs) {
      for (const [k, v] of Object.entries(hdrs)) {
        headers.set(k.toLowerCase(), String(v));
      }
    }
    return res;
  });
  res.status = vi.fn((code: number) => {
    statusCode = code;
    res.statusCode = code;
    return res;
  });
  res.json = vi.fn((obj: unknown) => {
    res.headersSent = true;
    responseBody = JSON.stringify(obj);
    return res;
  });
  res.on('data', (chunk: Buffer) => {
    responseBody += chunk.toString();
  });
  const origEnd = res.end.bind(res);
  res.end = (chunk?: unknown, ...rest: unknown[]) => {
    res.headersSent = true;
    const out = origEnd(chunk as never, ...(rest as never[]));
    res.emit('close');
    return out;
  };
  res.flushHeaders = vi.fn();

  return {
    req,
    res,
    getStatus: () => statusCode,
    getBody: () => JSON.parse(responseBody),
    getHeaders: () => headers,
  };
}

describe('McpController', () => {
  const mockDeps = {
    prisma: { masjid: { findUnique: vi.fn() }, auditLog: { create: vi.fn() } },
    platformService: { list: vi.fn().mockResolvedValue([]) },
    scheduleService: {},
    scheduleBuilder: {},
    iqamaRulesService: {},
    calendarOverrideService: {},
    qiyamConfigService: {},
    overrideService: {},
  };

  it('handles concurrent POST /api/v1/mcp requests without transport collision', async () => {
    const toolsService = new McpToolsService(
      mockDeps.prisma as never,
      mockDeps.platformService as never,
      mockDeps.scheduleService as never,
      mockDeps.scheduleBuilder as never,
      mockDeps.iqamaRulesService as never,
      mockDeps.calendarOverrideService as never,
      mockDeps.qiyamConfigService as never,
      mockDeps.overrideService as never,
    );
    const controller = new McpController(toolsService);

    const r1 = createMockReqRes({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'c1', version: '1.0.0' },
      },
    });
    const r2 = createMockReqRes({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/list',
      params: {},
    });

    await Promise.all([
      controller.handlePost(r1.req, r1.res),
      controller.handlePost(r2.req, r2.res),
    ]);

    expect(r1.getBody()).toMatchObject({
      result: { instructions: expect.any(String) },
    });
    expect(r2.getBody()).toMatchObject({
      result: { tools: expect.any(Array) },
    });
    expect(r1.getStatus()).toBe(200);
    expect(r2.getStatus()).toBe(200);
    expect(r1.getBody().result.instructions).toContain('Platform Superadmin');
    expect(r2.getBody().result.tools).toHaveLength(15);
  });

  it('returns 405 Method Not Allowed with Allow: POST on GET and DELETE', () => {
    const controller = new McpController({} as McpToolsService);

    const g = createMockReqRes(undefined);
    controller.handleGet(g.res);
    expect(g.getStatus()).toBe(405);
    expect(g.getHeaders().get('allow')).toBe('POST');

    const d = createMockReqRes(undefined);
    controller.handleDelete(d.res);
    expect(d.getStatus()).toBe(405);
    expect(d.getHeaders().get('allow')).toBe('POST');
  });

  it('rejects POST requests with 401 when mcpPrincipal is missing (fail closed)', async () => {
    const controller = new McpController({} as McpToolsService);
    const { req, res } = createMockReqRes(
      { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
      null,
    );
    await expect(controller.handlePost(req, res)).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
