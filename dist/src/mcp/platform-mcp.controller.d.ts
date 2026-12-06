import { ConfigService } from '@nestjs/config';
export declare class PlatformMcpController {
    private readonly configService;
    constructor(configService: ConfigService);
    getSetupInfo(): {
        configured: boolean;
        tokenStatus: import("./mcp-auth.guard").McpConfigStatus;
        endpointPath: string;
        transport: string;
        authMethods: string[];
        rateLimitPerMin: number;
        writeTenantScope: {
            masjidId: number;
            name: string;
        };
        readTools: import("./mcp-instructions").McpToolDescriptor[];
        writeTools: import("./mcp-instructions").McpToolDescriptor[];
        prompts: readonly [{
            readonly name: 'this-weeks-schedule';
            readonly title: "This Week's Schedule (Fri–Thu)";
            readonly description: 'Show this Friday–Thursday Azan & Iqama times';
        }, {
            readonly name: 'update-iqama-times';
            readonly title: 'Update Iqama Times';
            readonly description: 'Guided Iqama rule change with preview table & confirmation';
        }, {
            readonly name: 'temporary-override';
            readonly title: 'Temporary Prayer Override';
            readonly description: 'Set or cancel a temporary prayer time override';
        }, {
            readonly name: 'moon-sighting-and-eid';
            readonly title: 'Moon Sighting, Qiyam & Eid Setup';
            readonly description: 'Guided Hijri month-end moon sighting, Ramadan Qiyam, or Eid prayer setup';
        }];
        setupGuides: {
            envVarName: string;
            minTokenLength: number;
            tokenGenerationCommand: string;
            claudeCodeCommand: string;
            claudeDesktopConfig: {
                mcpServers: {
                    'iqama-engine': {
                        command: string;
                        args: string[];
                    };
                };
            };
            claudeProjectName: string;
            claudeProjectSystemPrompt: string;
        };
    };
}
