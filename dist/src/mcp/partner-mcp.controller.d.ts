import type { AuthenticatedRequest } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
export declare class PartnerMcpController {
    private readonly prisma;
    constructor(prisma: PrismaService);
    getSetupInfo(req: AuthenticatedRequest, xMasjidIdHeader?: string): Promise<{
        endpointPath: string;
        transport: string;
        authMethod: string;
        scope: string;
        rateLimitPerMin: number;
        masjid: {
            id: number;
            slug: string;
            name: string;
            timezone: string;
            status: string;
        };
        readTools: import("./mcp-instructions").McpToolDescriptorFull[];
        writeTools: import("./mcp-instructions").McpToolDescriptorFull[];
        prompts: ({
            readonly name: 'this-weeks-schedule';
            readonly title: "This Week's Schedule (Fri–Thu)";
            readonly description: 'Show this Friday–Thursday Azan & Iqama times';
        } | {
            readonly name: 'update-iqama-times';
            readonly title: 'Update Iqama Times';
            readonly description: 'Guided Iqama rule change with preview table & confirmation';
            readonly requiredPermission: 'masjid:iqama:write';
        } | {
            readonly name: 'temporary-override';
            readonly title: 'Temporary Prayer Override';
            readonly description: 'Set or cancel a temporary prayer time override';
            readonly requiredPermission: 'masjid:overrides:write';
        } | {
            readonly name: 'eid-and-qiyam';
            readonly title: 'Eid & Qiyam Setup';
            readonly description: 'Guided Eid prayer and Ramadan Qiyam setup (no moon-sighting)';
            readonly requiredPermission: 'masjid:overrides:write';
        } | {
            readonly name: 'update-masjid-profile';
            readonly title: 'Update Masjid Profile';
            readonly description: 'Guided masjid name, address, coordinates, timezone, or theme color update';
            readonly requiredPermission: 'masjid:profile:write';
        })[] | readonly [{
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
            connectorUrl: string;
            claudeCodeCommand: string;
            claudeProjectName: string;
            claudeProjectSystemPrompt: string;
        };
    }>;
}
