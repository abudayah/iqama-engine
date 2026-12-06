import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { PartnerMcpController } from './partner-mcp.controller';

function makeReq(
  role: string,
  masjidId: number | null = null,
  masjidStatus: string | null = null,
  displayName: string | null = null,
  email = 'user@example.com',
): any {
  return {
    headers: {},
    protocol: 'https',
    get: (name: string) =>
      name.toLowerCase() === 'host' ? 'iqama.theisbc.ca' : undefined,
    principal: {
      actorId: 1,
      email,
      role,
      displayName,
      masjidId,
      masjidStatus,
    },
  };
}

function makePrisma(masjids: Record<number, any>) {
  return {
    masjid: {
      findUnique: vi.fn(({ where }: { where: { id: number } }) =>
        Promise.resolve(masjids[where.id] ?? null),
      ),
    },
  };
}

describe('PartnerMcpController', () => {
  const defaultMasjids = {
    1: {
      id: 1,
      slug: 'masjid-al-hidayah',
      name: 'Masjid al-Hidayah',
      timezone: 'America/Vancouver',
      status: 'ACTIVE',
    },
    3: {
      id: 3,
      slug: 'west-masjid',
      name: 'West Masjid',
      timezone: 'America/Edmonton',
      status: 'ACTIVE',
    },
    5: {
      id: 5,
      slug: 'east-masjid',
      name: 'East Masjid',
      timezone: 'America/Toronto',
      status: 'ACTIVE',
    },
    7: {
      id: 7,
      slug: 'north-masjid',
      name: 'North Masjid',
      timezone: 'America/Toronto',
      status: 'ACTIVE',
    },
  };

  it('returns mcp:partner scope, real masjid metadata, and role-filtered tools for MASJID_OWNER', async () => {
    const controller = new PartnerMcpController(
      makePrisma(defaultMasjids) as any,
    );
    const req = makeReq('MASJID_OWNER', 5, 'ACTIVE', 'Imam Bilal');
    const result = await controller.getSetupInfo(req, undefined);

    expect(result.scope).toBe('mcp:partner');
    expect(result.authMethod).toBe('oauth2');
    expect(result.endpointPath).toBe('/api/v1/mcp');
    expect(result.masjid).toEqual({
      id: 5,
      slug: 'east-masjid',
      name: 'East Masjid',
      timezone: 'America/Toronto',
      status: 'ACTIVE',
    });
    expect(result.setupGuides.claudeProjectName).toBe('East Masjid Schedule');
    expect(result.setupGuides.claudeProjectSystemPrompt).toContain(
      'East Masjid',
    );
    expect(result.setupGuides.claudeProjectSystemPrompt).toContain(
      'America/Toronto',
    );
    expect(result.setupGuides.connectorUrl).toBe(
      'https://iqama.theisbc.ca/api/v1/mcp',
    );
    expect(result.readTools.map((t: { name: string }) => t.name)).toContain(
      'get_masjid_profile',
    );
    expect(result.writeTools.map((t: { name: string }) => t.name)).toContain(
      'update_masjid_profile',
    );
    expect(result.writeTools.map((t: { name: string }) => t.name)).toContain(
      'save_iqama_rules_version',
    );
    const allNames = [
      ...result.readTools.map((t: { name: string }) => t.name),
      ...result.writeTools.map((t: { name: string }) => t.name),
    ];
    expect(allNames).not.toContain('list_masjids');
    expect(allNames).not.toContain('submit_hijri_override');
  });

  it('returns mcp:partner scope with restricted tools for MASJID_EDITOR', async () => {
    const controller = new PartnerMcpController(
      makePrisma(defaultMasjids) as any,
    );
    const req = makeReq('MASJID_EDITOR', 5, 'ACTIVE');
    const result = await controller.getSetupInfo(req, undefined);

    expect(result.scope).toBe('mcp:partner');
    const writeNames = result.writeTools.map((t: { name: string }) => t.name);
    expect(writeNames).not.toContain('update_masjid_profile');
    expect(writeNames).not.toContain('save_iqama_rules_version');
    expect(writeNames).toContain('create_or_update_override');
  });

  it('partner roles ignore x-masjid-id header and always use their own masjidId', async () => {
    const controller = new PartnerMcpController(
      makePrisma(defaultMasjids) as any,
    );
    const req = makeReq('MASJID_ADMIN', 7, 'ACTIVE');
    const result = await controller.getSetupInfo(req, '99');
    expect(result.masjid.id).toBe(7);
    expect(result.masjid.name).toBe('North Masjid');
  });

  it('PLATFORM_ADMIN can use x-masjid-id header or defaults to 1', async () => {
    const controller = new PartnerMcpController(
      makePrisma(defaultMasjids) as any,
    );
    const req = makeReq('PLATFORM_ADMIN', null);
    const resultDefault = await controller.getSetupInfo(req, undefined);
    expect(resultDefault.scope).toBe('mcp:superadmin');
    expect(resultDefault.masjid.id).toBe(1);

    const resultHeader = await controller.getSetupInfo(req, '3');
    expect(resultHeader.masjid.id).toBe(3);
    expect(resultHeader.masjid.name).toBe('West Masjid');

    await expect(controller.getSetupInfo(req, 'invalid')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('throws NotFoundException when masjid does not exist', async () => {
    const controller = new PartnerMcpController(makePrisma({}) as any);
    const req = makeReq('MASJID_OWNER', 999, 'ACTIVE');
    await expect(controller.getSetupInfo(req, undefined)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('shows PENDING_APPROVAL status in masjid field', async () => {
    const controller = new PartnerMcpController(
      makePrisma({
        5: {
          id: 5,
          slug: 'east-masjid',
          name: 'East Masjid',
          timezone: 'America/Toronto',
          status: 'PENDING_APPROVAL',
        },
      }) as any,
    );
    const req = makeReq('MASJID_OWNER', 5, 'PENDING_APPROVAL');
    const result = await controller.getSetupInfo(req, undefined);
    expect(result.masjid.status).toBe('PENDING_APPROVAL');
  });
});
