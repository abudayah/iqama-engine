"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.McpController = void 0;
const common_1 = require("@nestjs/common");
const streamableHttp_js_1 = require("@modelcontextprotocol/sdk/server/streamableHttp.js");
const mcp_auth_guard_1 = require("./mcp-auth.guard");
const mcp_tools_service_1 = require("./mcp-tools.service");
let McpController = class McpController {
    mcpTools;
    constructor(mcpTools) {
        this.mcpTools = mcpTools;
    }
    async handlePost(req, res) {
        const principal = req.mcpPrincipal;
        if (!principal) {
            throw new common_1.UnauthorizedException('MCP authentication principal is missing');
        }
        const server = this.mcpTools.createServer(principal);
        const transport = new streamableHttp_js_1.StreamableHTTPServerTransport({
            sessionIdGenerator: undefined,
            enableJsonResponse: true,
        });
        res.on('close', () => {
            void transport.close().catch(() => undefined);
            void server.close().catch(() => undefined);
        });
        try {
            await server.connect(transport);
            await transport.handleRequest(req, res, req.body);
        }
        catch (err) {
            void transport.close().catch(() => undefined);
            void server.close().catch(() => undefined);
            if (!res.headersSent) {
                res.status(common_1.HttpStatus.INTERNAL_SERVER_ERROR).json({
                    jsonrpc: '2.0',
                    error: {
                        code: -32603,
                        message: err instanceof Error ? err.message : 'Internal server error',
                    },
                    id: null,
                });
            }
        }
    }
    handleGet(res) {
        res.setHeader('Allow', 'POST');
        res.status(common_1.HttpStatus.METHOD_NOT_ALLOWED).json({
            jsonrpc: '2.0',
            error: {
                code: -32000,
                message: 'Method Not Allowed. Use POST /api/v1/mcp.',
            },
            id: null,
        });
    }
    handleDelete(res) {
        res.setHeader('Allow', 'POST');
        res.status(common_1.HttpStatus.METHOD_NOT_ALLOWED).json({
            jsonrpc: '2.0',
            error: {
                code: -32000,
                message: 'Method Not Allowed. Use POST /api/v1/mcp.',
            },
            id: null,
        });
    }
};
exports.McpController = McpController;
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], McpController.prototype, "handlePost", null);
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], McpController.prototype, "handleGet", null);
__decorate([
    (0, common_1.Delete)(),
    __param(0, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], McpController.prototype, "handleDelete", null);
exports.McpController = McpController = __decorate([
    (0, common_1.Controller)('api/v1/mcp'),
    (0, common_1.UseGuards)(mcp_auth_guard_1.McpAuthGuard),
    __metadata("design:paramtypes", [mcp_tools_service_1.McpToolsService])
], McpController);
//# sourceMappingURL=mcp.controller.js.map