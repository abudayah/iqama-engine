import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_RULE_SET } from '../iqama-rules/iqama-rules.seed';
import type { DailySchedule } from '../schedule/daily-schedule.interface';
import { McpToolsService } from './mcp-tools.service';

const makeDay = (
  date: string,
  overrides: Partial<DailySchedule> = {},
): DailySchedule => ({
  date,
  timezone: 'America/Vancouver',
  hijri_date: 'Shawwal 1, 1448',
  hijri_day: 1,
  hijri_month: 10,
  day_of_week: 'Wednesday',
  is_dst: false,
  fajr: { azan: '05:10', iqama: '05:30' },
  sunrise: '06:35',
  dhuhr: { azan: '13:20', iqama: '13:45' },
  asr: { azan: '16:40', iqama: '17:00' },
  asr_hanafi: '17:25',
  maghrib: { azan: '19:10', iqama: '19:15' },
  isha: { azan: '20:30', iqama: '20:45' },
  metadata: { calculation_method: 'NorthAmerica', has_overrides: false },
  ...overrides,
});

function createHarness() {
  const masjid1 = {
    id: 1,
    slug: 'masjid-al-hidayah',
    name: 'Masjid al-Hidayah',
    address: '2626 Kingsway Ave',
    latitude: 49.2652,
    longitude: -122.7879,
    timezone: 'America/Vancouver',
    status: 'ACTIVE',
    isActive: true,
    logoKey: 'secret-logo-key',
  };
  const masjid2 = {
    ...masjid1,
    id: 2,
    slug: 'east-masjid',
    name: 'East Masjid',
    timezone: 'America/Toronto',
  };
  const masjid3 = {
    ...masjid1,
    id: 3,
    slug: 'demo-tutorial-masjid',
    name: 'Demo Tutorial Masjid',
    status: 'SUSPENDED',
    isActive: true,
  };

  const prisma: any = {
    masjid: {
      findUnique: vi.fn(async ({ where: { id } }) =>
        id === 1 ? masjid1 : id === 2 ? masjid2 : id === 3 ? masjid3 : null,
      ),
    },
    calendarOverride: {
      findUnique: vi.fn().mockResolvedValue(null),
    },
    specialPrayer: {
      findUnique: vi.fn().mockResolvedValue(null),
    },
    auditLog: {
      create: vi.fn().mockResolvedValue({ id: 1 }),
    },
  };

  const platformService: any = {
    list: vi.fn().mockResolvedValue([masjid1, masjid2]),
  };

  const scheduleService: any = {
    getScheduleForDate: vi
      .fn()
      .mockImplementation(async (date: string) => makeDay(date)),
    getScheduleForRange: vi
      .fn()
      .mockImplementation(async (start: string, end: string) => [
        makeDay(start),
        ...(end !== start ? [makeDay(end)] : []),
      ]),
  };

  const scheduleBuilder: any = {
    invalidateCache: vi.fn().mockResolvedValue(undefined),
  };

  const iqamaRulesService: any = {
    getConfig: vi.fn().mockResolvedValue({
      mode: 'db',
      currentRevision: 2,
      today: '2026-12-06',
      timezone: 'America/Vancouver',
      defaultEffectiveFrom: '2026-12-11',
      effective: {
        versionId: 1,
        effectiveFrom: '2026-11-13',
        rules: DEFAULT_RULE_SET,
      },
      latest: {
        versionId: 2,
        effectiveFrom: '2026-11-20',
        rules: DEFAULT_RULE_SET,
      },
      upcoming: [],
      versions: [
        {
          id: 1,
          effectiveFrom: '2026-11-13',
          createdAt: new Date('2026-11-13'),
          createdBy: 'seed',
          reason: 'Initial',
          settings: JSON.stringify(DEFAULT_RULE_SET),
        },
        {
          id: 2,
          effectiveFrom: '2026-11-20',
          createdAt: new Date('2026-11-20'),
          createdBy: 'admin@example.com',
          reason: 'Winter',
          settings: JSON.stringify(DEFAULT_RULE_SET),
        },
      ],
    }),
    getCatalog: vi.fn().mockReturnValue({ baseTypes: [], modifiers: [] }),
    preview: vi.fn().mockResolvedValue({
      previewId: 'ipv_123456',
      currentRevision: 2,
      effectiveFrom: '2026-12-11',
      requestHash: 'hash123',
      warnings: [],
      conflicts: [],
      days: [
        {
          date: '2026-12-11',
          day_of_week: 'Friday',
          prayers: {
            fajr: {
              azan: '06:10',
              current: { iqama: '06:30', clamped: false },
              proposed: { iqama: '06:35', clamped: false },
            },
            dhuhr: {
              azan: '12:15',
              current: { iqama: '13:40', clamped: false },
              proposed: { iqama: '13:40', clamped: false },
            },
            asr: {
              azan: '14:20',
              current: { iqama: '15:00', clamped: false },
              proposed: { iqama: '15:00', clamped: false },
            },
            maghrib: {
              azan: '16:15',
              current: { iqama: '16:20', clamped: false },
              proposed: { iqama: '16:20', clamped: false },
            },
            isha: {
              azan: '17:50',
              current: { iqama: '19:30', clamped: false },
              proposed: { iqama: '19:30', clamped: false },
            },
          },
        },
      ],
      summary: { daysChanged: 1, conflictDays: 0 },
    }),
    createVersion: vi.fn().mockResolvedValue({
      id: 3,
      effectiveFrom: '2026-12-11',
      reason: 'Adjusted Fajr',
      createdBy: 'mcp-superadmin',
    }),
  };

  const calendarOverrideService: any = {
    getStatus: vi.fn().mockResolvedValue({
      gregorianDate: '2026-12-06',
      hijriYear: 1448,
      hijriMonth: 6,
      hijriDay: 25,
      hasOverride: false,
      overrideLength: null,
    }),
    getEidPrayers: vi.fn().mockResolvedValue([
      {
        type: 'EID_AL_FITR',
        date: '2027-03-10',
        source: 'override',
        prayers: [{ label: '1st Eid Prayer', time: '07:30' }],
      },
    ]),
    submitOverride: vi.fn().mockResolvedValue(undefined),
    upsertSpecialPrayer: vi.fn().mockResolvedValue(undefined),
  };

  const qiyamConfigService: any = {
    getForYear: vi
      .fn()
      .mockResolvedValue({ hijri_year: 1448, start_time: '02:30' }),
    upsert: vi.fn().mockResolvedValue(undefined),
  };

  const overrideRecord = {
    id: 42,
    masjidId: 1,
    prayer: 'fajr',
    overrideType: 'FIXED',
    value: '05:45',
    startDate: new Date('2026-12-10'),
    endDate: new Date('2026-12-12'),
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
  };

  const overrideService: any = {
    listOverrides: vi.fn().mockResolvedValue([overrideRecord]),
    getOverride: vi.fn().mockResolvedValue(overrideRecord),
    createOverride: vi.fn().mockResolvedValue(overrideRecord),
    updateOverride: vi
      .fn()
      .mockResolvedValue({ ...overrideRecord, value: '06:00' }),
    softDeleteOverride: vi.fn().mockResolvedValue(overrideRecord),
  };

  const service = new McpToolsService(
    prisma,
    platformService,
    scheduleService,
    scheduleBuilder,
    iqamaRulesService,
    calendarOverrideService,
    qiyamConfigService,
    overrideService,
  );

  return {
    service,
    prisma,
    platformService,
    scheduleService,
    scheduleBuilder,
    iqamaRulesService,
    calendarOverrideService,
    qiyamConfigService,
    overrideService,
  };
}

describe('McpToolsService', () => {
  let client: Client;
  let serverClose: () => Promise<void>;
  let h: ReturnType<typeof createHarness>;

  beforeEach(async () => {
    h = createHarness();
    const server = h.service.createServer();
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    client = new Client({ name: 'test-client', version: '1.0.0' });
    await client.connect(clientTransport);
    serverClose = async () => {
      await client.close();
      await server.close();
    };
  });

  afterEach(async () => {
    await serverClose();
  });

  it('configures Imam UX instructions and registers all 4 starter prompts', async () => {
    const instructions = client.getInstructions();
    expect(instructions).toContain('Markdown');
    expect(instructions).toContain('12-hour');
    expect(instructions).toContain('Confirm');

    const { prompts } = await client.listPrompts();
    expect(prompts.map((p) => p.name).sort()).toEqual([
      'moon-sighting-and-eid',
      'temporary-override',
      'this-weeks-schedule',
      'update-iqama-times',
    ]);

    const promptRes = await client.getPrompt({ name: 'this-weeks-schedule' });
    expect(promptRes.messages.length).toBe(1);
  });

  it('exposes strictly the allowlisted 15 tools with proper readOnlyHint / destructiveHint annotations', async () => {
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name).sort();
    const expectedRead = [
      'get_eid_prayers',
      'get_hijri_status',
      'get_iqama_rules',
      'get_iqama_rules_catalog',
      'get_qiyam_config',
      'get_schedule',
      'list_masjids',
      'list_overrides',
      'preview_iqama_rules',
    ];
    const expectedWrite = [
      'create_or_update_override',
      'save_iqama_rules_version',
      'set_eid_prayers',
      'set_qiyam_config',
      'soft_delete_override',
      'submit_hijri_override',
    ];
    expect(names).toEqual([...expectedRead, ...expectedWrite].sort());

    for (const tool of tools) {
      expect(tool.annotations?.openWorldHint).toBe(false);
      if (expectedRead.includes(tool.name)) {
        expect(tool.annotations?.readOnlyHint).toBe(true);
      } else {
        expect(tool.annotations?.readOnlyHint).toBe(false);
        expect(tool.annotations?.destructiveHint).toBe(true);
      }
    }
  });

  it('strips logoKey in list_masjids and validates get_schedule constraints', async () => {
    const res = await client.callTool({ name: 'list_masjids', arguments: {} });
    const text = (res.content[0] as { text: string }).text;
    expect(text).not.toContain('logoKey');
    expect(text).not.toContain('secret-logo-key');

    const errMutual = await client.callTool({
      name: 'get_schedule',
      arguments: { date: '2026-12-06', start_date: '2026-12-06' },
    });
    expect(errMutual.isError).toBe(true);

    const errRange = await client.callTool({
      name: 'get_schedule',
      arguments: { start_date: '2026-01-01', end_date: '2027-01-10' },
    });
    expect(errRange.isError).toBe(true);

    const ok = await client.callTool({
      name: 'get_schedule',
      arguments: { masjidId: 2, date: '2026-12-06' },
    });
    expect(ok.isError).toBeFalsy();
    expect(h.scheduleService.getScheduleForDate).toHaveBeenCalledWith(
      '2026-12-06',
      2,
    );
  });

  it('omits raw settings on older versions in get_iqama_rules unless versionId is requested', async () => {
    const summaryRes = await client.callTool({
      name: 'get_iqama_rules',
      arguments: {},
    });
    const summary = JSON.parse(
      (summaryRes.content[0] as { text: string }).text,
    );
    expect(summary.versions[0].settings).toBeUndefined();

    const detailRes = await client.callTool({
      name: 'get_iqama_rules',
      arguments: { versionId: 1 },
    });
    const detail = JSON.parse((detailRes.content[0] as { text: string }).text);
    expect(detail.requestedVersion.id).toBe(1);
    expect(detail.requestedVersion.rules).toBeDefined();
  });

  it('always passes admin=true and masjid timezone in get_eid_prayers', async () => {
    const res = await client.callTool({
      name: 'get_eid_prayers',
      arguments: { masjidId: 2 },
    });
    expect(res.isError).toBeFalsy();
    expect(h.calendarOverrideService.getEidPrayers).toHaveBeenCalledWith(
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      true,
      2,
      'America/Toronto',
    );
  });

  it('requires masjidId on every superadmin write tool and writes nothing when omitted', async () => {
    const saveRes = await client.callTool({
      name: 'save_iqama_rules_version',
      arguments: {
        rules: DEFAULT_RULE_SET,
        previewId: 'ipv_123456',
        expectedRevision: 2,
        effectiveFrom: '2026-12-11',
      },
    });
    expect(saveRes.isError).toBe(true);
    expect(h.iqamaRulesService.createVersion).not.toHaveBeenCalled();

    const overrideRes = await client.callTool({
      name: 'create_or_update_override',
      arguments: {
        prayer: 'fajr',
        overrideType: 'FIXED',
        value: '05:45',
        startDate: '2026-12-10',
        endDate: '2026-12-12',
      },
    });
    expect(overrideRes.isError).toBe(true);
    expect(h.overrideService.createOverride).not.toHaveBeenCalled();
    expect(h.overrideService.updateOverride).not.toHaveBeenCalled();

    const deleteRes = await client.callTool({
      name: 'soft_delete_override',
      arguments: { id: 42 },
    });
    expect(deleteRes.isError).toBe(true);
    expect(h.overrideService.softDeleteOverride).not.toHaveBeenCalled();

    const qiyamRes = await client.callTool({
      name: 'set_qiyam_config',
      arguments: { start_time: '02:30' },
    });
    expect(qiyamRes.isError).toBe(true);
    expect(h.qiyamConfigService.upsert).not.toHaveBeenCalled();

    const eidRes = await client.callTool({
      name: 'set_eid_prayers',
      arguments: {
        type: 'EID_AL_ADHA',
        hijriYear: 1448,
        date: '2027-05-17',
        firstPrayerTime: '07:15',
      },
    });
    expect(eidRes.isError).toBe(true);
    expect(
      h.calendarOverrideService.upsertSpecialPrayer,
    ).not.toHaveBeenCalled();

    const hijriWithEidRes = await client.callTool({
      name: 'submit_hijri_override',
      arguments: {
        hijriYear: 1448,
        hijriMonth: 9,
        length: 29,
        eidConfig: {
          type: 'EID_AL_FITR',
          date: '2027-03-10',
          firstPrayerTime: '07:30',
        },
      },
    });
    expect(hijriWithEidRes.isError).toBe(true);
    expect(h.calendarOverrideService.submitOverride).not.toHaveBeenCalled();
  });

  it('save_iqama_rules_version supports masjidId=1 and non-default masjidId=2, guards far-future dates, logs AuditLog, and returns masjid + live schedule', async () => {
    const rulesRead = await client.callTool({
      name: 'get_iqama_rules',
      arguments: { masjidId: 2 },
    });
    expect(rulesRead.isError).toBeFalsy();
    expect(
      JSON.parse((rulesRead.content[0] as { text: string }).text).masjid,
    ).toEqual({
      id: 2,
      name: 'East Masjid',
      timezone: 'America/Toronto',
    });

    const previewRes = await client.callTool({
      name: 'preview_iqama_rules',
      arguments: { masjidId: 2, rules: DEFAULT_RULE_SET },
    });
    expect(previewRes.isError).toBeFalsy();
    expect(
      JSON.parse((previewRes.content[0] as { text: string }).text).masjid,
    ).toEqual({
      id: 2,
      name: 'East Masjid',
      timezone: 'America/Toronto',
    });

    const farFuture = await client.callTool({
      name: 'save_iqama_rules_version',
      arguments: {
        masjidId: 1,
        rules: DEFAULT_RULE_SET,
        previewId: 'ipv_123456',
        expectedRevision: 2,
        effectiveFrom: '2028-01-07',
      },
    });
    expect(farFuture.isError).toBe(true);
    expect(h.iqamaRulesService.createVersion).not.toHaveBeenCalled();

    const ok = await client.callTool({
      name: 'save_iqama_rules_version',
      arguments: {
        masjidId: 1,
        rules: DEFAULT_RULE_SET,
        previewId: 'ipv_123456',
        expectedRevision: 2,
        effectiveFrom: '2026-12-11',
        reason: 'Adjusted Fajr',
      },
    });
    expect(ok.isError).toBeFalsy();
    expect(h.iqamaRulesService.createVersion).toHaveBeenCalledWith(
      expect.objectContaining({ previewId: 'ipv_123456', expectedRevision: 2 }),
      'mcp-superadmin',
      1,
    );
    expect(h.prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorId: null,
        actorRole: 'MCP_SUPERADMIN',
        masjidId: 1,
        action: 'IQAMA_RULE_VERSION_CREATED',
      }),
    });
    const payload = JSON.parse((ok.content[0] as { text: string }).text);
    expect(payload.liveSchedule.days.length).toBeGreaterThan(0);

    const okMasjid2 = await client.callTool({
      name: 'save_iqama_rules_version',
      arguments: {
        masjidId: 2,
        rules: DEFAULT_RULE_SET,
        previewId: 'ipv_masjid2',
        expectedRevision: 2,
        effectiveFrom: '2026-12-11',
        reason: 'East Masjid update',
      },
    });
    expect(okMasjid2.isError).toBeFalsy();
    expect(h.iqamaRulesService.createVersion).toHaveBeenCalledWith(
      expect.objectContaining({
        previewId: 'ipv_masjid2',
        expectedRevision: 2,
      }),
      'mcp-superadmin',
      2,
    );
    expect(h.prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        masjidId: 2,
        action: 'IQAMA_RULE_VERSION_CREATED',
      }),
    });
    const payload2 = JSON.parse(
      (okMasjid2.content[0] as { text: string }).text,
    );
    expect(payload2.masjidId).toBe(2);
  });

  it('rejects writes to a SUSPENDED masjid', async () => {
    const res = await client.callTool({
      name: 'save_iqama_rules_version',
      arguments: {
        masjidId: 3,
        rules: DEFAULT_RULE_SET,
        previewId: 'ipv_123456',
        expectedRevision: 1,
        effectiveFrom: '2026-12-11',
      },
    });
    expect(res.isError).toBe(true);
    expect((res.content[0] as { text: string }).text).toMatch(/suspended/i);
    expect(h.iqamaRulesService.createVersion).not.toHaveBeenCalled();
  });

  it('invalidates global epoch 0 on submit_hijri_override and uses canonical Eid labels', async () => {
    const res = await client.callTool({
      name: 'submit_hijri_override',
      arguments: {
        masjidId: 1,
        hijriYear: 1448,
        hijriMonth: 9,
        length: 29,
        eidConfig: {
          type: 'EID_AL_FITR',
          date: '2027-03-10',
          firstPrayerTime: '07:30',
          secondPrayerTime: '09:00',
        },
      },
    });
    expect(res.isError).toBeFalsy();
    expect(h.calendarOverrideService.submitOverride).toHaveBeenCalledWith(
      {
        hijriYear: 1448,
        hijriMonth: 9,
        length: 29,
        eidConfig: {
          type: 'EID_AL_FITR',
          date: '2027-03-10',
          prayers: [
            { label: '1st Eid Prayer', time: '07:30' },
            { label: '2nd Eid Prayer', time: '09:00' },
          ],
        },
      },
      1,
    );
    expect(h.scheduleBuilder.invalidateCache).toHaveBeenCalledWith(
      undefined,
      undefined,
      0,
    );
    expect(h.prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorRole: 'MCP_SUPERADMIN',
        masjidId: null,
        action: 'CALENDAR_OVERRIDE_SUBMITTED',
      }),
    });
  });

  it('defaults set_qiyam_config and set_eid_prayers to masjidId=1 and supports non-default masjidId', async () => {
    const qiyamRes = await client.callTool({
      name: 'set_qiyam_config',
      arguments: { masjidId: 2, start_time: '02:30' },
    });
    expect(qiyamRes.isError).toBeFalsy();
    expect(h.qiyamConfigService.upsert).toHaveBeenCalledWith(1448, '02:30', 2);
    expect(h.scheduleBuilder.invalidateCache).toHaveBeenCalledWith(
      undefined,
      undefined,
      2,
    );
    expect(h.prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorRole: 'MCP_SUPERADMIN',
        masjidId: 2,
        action: 'QIYAM_UPDATED',
      }),
    });

    const eidRes = await client.callTool({
      name: 'set_eid_prayers',
      arguments: {
        masjidId: 2,
        type: 'EID_AL_ADHA',
        hijriYear: 1448,
        date: '2027-05-17',
        firstPrayerTime: '07:15',
        secondPrayerTime: '08:45',
      },
    });
    expect(eidRes.isError).toBeFalsy();
    expect(h.calendarOverrideService.upsertSpecialPrayer).toHaveBeenCalledWith(
      'EID_AL_ADHA',
      1448,
      '2027-05-17',
      [
        { label: '1st Eid Prayer', time: '07:15' },
        { label: '2nd Eid Prayer', time: '08:45' },
      ],
      2,
    );
    expect(h.prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorRole: 'MCP_SUPERADMIN',
        masjidId: 2,
        action: 'EID_PRAYERS_UPDATED',
      }),
    });
  });

  it('handles create_or_update_override and soft_delete_override with explicit masjidId and AuditLog', async () => {
    const badOffset = await client.callTool({
      name: 'create_or_update_override',
      arguments: {
        masjidId: 1,
        prayer: 'fajr',
        overrideType: 'OFFSET',
        value: '05:30',
        startDate: '2026-12-10',
        endDate: '2026-12-12',
      },
    });
    expect(badOffset.isError).toBe(true);

    const created = await client.callTool({
      name: 'create_or_update_override',
      arguments: {
        masjidId: 1,
        prayer: 'fajr',
        overrideType: 'FIXED',
        value: '05:45',
        startDate: '2026-12-10',
        endDate: '2026-12-12',
      },
    });
    expect(created.isError).toBeFalsy();
    expect(
      JSON.parse((created.content[0] as { text: string }).text).masjid,
    ).toEqual({
      id: 1,
      name: 'Masjid al-Hidayah',
      timezone: 'America/Vancouver',
    });
    expect(h.overrideService.createOverride).toHaveBeenCalledWith(
      {
        prayer: 'fajr',
        overrideType: 'FIXED',
        value: '05:45',
        startDate: '2026-12-10',
        endDate: '2026-12-12',
      },
      1,
    );

    const updated = await client.callTool({
      name: 'create_or_update_override',
      arguments: { masjidId: 1, id: 42, value: '06:00' },
    });
    expect(updated.isError).toBeFalsy();
    expect(h.overrideService.updateOverride).toHaveBeenCalledWith(
      42,
      { value: '06:00' },
      1,
    );

    const deleted = await client.callTool({
      name: 'soft_delete_override',
      arguments: { masjidId: 1, id: 42 },
    });
    expect(deleted.isError).toBeFalsy();
    expect(h.overrideService.softDeleteOverride).toHaveBeenCalledWith(42, 1);
    expect(h.prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorRole: 'MCP_SUPERADMIN',
        masjidId: 1,
        action: 'OVERRIDE_DELETED',
      }),
    });
  });
});

// ----- Partner principal tests -----

function makePartnerPrincipal(
  overrides: Partial<{
    actorRole: string;
    email: string;
    masjidId: number;
    permissions: string[];
  }> = {},
) {
  return {
    kind: 'partner' as const,
    authMethod: 'oauth' as const,
    actorId: 10,
    actorRole: (overrides.actorRole ?? 'MASJID_OWNER') as
      'MASJID_OWNER' | 'MASJID_ADMIN' | 'MASJID_EDITOR',
    email: overrides.email ?? 'owner@east.com',
    masjidId: overrides.masjidId ?? 2,
    masjidName: 'East Masjid',
    masjidSlug: 'east-masjid',
    masjidTimezone: 'America/Toronto',
    masjidStatus: 'ACTIVE',
    permissions: (overrides.permissions ?? [
      'platform:governance:read',
      'masjid:profile:write',
      'masjid:iqama:write',
      'masjid:overrides:write',
      'masjid:staff:manage',
      'masjid:apikeys:manage',
    ]) as any,
    scope: 'mcp:partner' as const,
  };
}

describe('McpToolsService — partner principal', () => {
  let ownerClient: Client;
  let editorClient: Client;
  let ownerClose: () => Promise<void>;
  let editorClose: () => Promise<void>;
  let h: ReturnType<typeof createHarness>;

  beforeEach(async () => {
    h = createHarness();

    // mock requireMasjidFull for update_masjid_profile
    h.prisma.masjid.findUnique = vi
      .fn()
      .mockImplementation(async ({ where }: { where: { id: number } }) => {
        const base = {
          id: where.id,
          slug: 'east-masjid',
          name: 'East Masjid',
          address: '123 Main St',
          latitude: 49.0,
          longitude: -122.0,
          timezone: 'America/Toronto',
          themeColor: '#00AA00',
          status: 'ACTIVE',
          isActive: true,
        };
        return base;
      });
    h.prisma.masjid.update = vi.fn().mockResolvedValue({
      id: 2,
      slug: 'east-masjid',
      name: 'East Masjid Updated',
      address: '456 New Ave',
      latitude: 49.0,
      longitude: -122.0,
      timezone: 'America/Toronto',
      themeColor: '#00AA00',
      status: 'ACTIVE',
      isActive: true,
    });

    // MASJID_OWNER — full partner permissions
    const ownerPrincipal = makePartnerPrincipal();
    const ownerServer = h.service.createServer(ownerPrincipal);
    const [ownerClientTransport, ownerServerTransport] =
      InMemoryTransport.createLinkedPair();
    await ownerServer.connect(ownerServerTransport);
    ownerClient = new Client({ name: 'owner-client', version: '1.0.0' });
    await ownerClient.connect(ownerClientTransport);
    ownerClose = async () => {
      await ownerClient.close();
      await ownerServer.close();
    };

    // MASJID_EDITOR — only masjid:overrides:write
    const editorPrincipal = makePartnerPrincipal({
      actorRole: 'MASJID_EDITOR',
      email: 'editor@east.com',
      permissions: ['platform:governance:read', 'masjid:overrides:write'],
    });
    const editorServer = h.service.createServer(editorPrincipal);
    const [editorClientTransport, editorServerTransport] =
      InMemoryTransport.createLinkedPair();
    await editorServer.connect(editorServerTransport);
    editorClient = new Client({ name: 'editor-client', version: '1.0.0' });
    await editorClient.connect(editorClientTransport);
    editorClose = async () => {
      await editorClient.close();
      await editorServer.close();
    };
  });

  afterEach(async () => {
    await ownerClose();
    await editorClose();
  });

  it('MASJID_OWNER has correct tool surface: get_masjid_profile, update_masjid_profile, preview/save iqama, overrides, Qiyam, Eid; no list_masjids or submit_hijri_override', async () => {
    const { tools } = await ownerClient.listTools();
    const names = tools.map((t) => t.name).sort();

    expect(names).toContain('get_masjid_profile');
    expect(names).toContain('update_masjid_profile');
    expect(names).toContain('preview_iqama_rules');
    expect(names).toContain('save_iqama_rules_version');
    expect(names).toContain('create_or_update_override');
    expect(names).toContain('soft_delete_override');
    expect(names).toContain('set_qiyam_config');
    expect(names).toContain('set_eid_prayers');
    expect(names).toContain('get_schedule');
    expect(names).toContain('get_iqama_rules');

    expect(names).not.toContain('list_masjids');
    expect(names).not.toContain('submit_hijri_override');
  });

  it('MASJID_EDITOR lacks preview_iqama_rules, save_iqama_rules_version, update_masjid_profile, list_masjids, submit_hijri_override', async () => {
    const { tools } = await editorClient.listTools();
    const names = tools.map((t) => t.name).sort();

    expect(names).not.toContain('preview_iqama_rules');
    expect(names).not.toContain('save_iqama_rules_version');
    expect(names).not.toContain('update_masjid_profile');
    expect(names).not.toContain('list_masjids');
    expect(names).not.toContain('submit_hijri_override');

    // But has override tools
    expect(names).toContain('create_or_update_override');
    expect(names).toContain('soft_delete_override');
    expect(names).toContain('set_qiyam_config');
    expect(names).toContain('set_eid_prayers');
  });

  it('partner tools use principal.masjidId (not masjid 1)', async () => {
    await ownerClient.callTool({
      name: 'get_schedule',
      arguments: { date: '2026-12-06' },
    });
    expect(h.scheduleService.getScheduleForDate).toHaveBeenCalledWith(
      '2026-12-06',
      2, // masjidId = 2 (East Masjid), NOT 1
    );
  });

  it('partner instructions contain masjid name and timezone, omit moon-sighting', () => {
    const instructions = ownerClient.getInstructions();
    expect(instructions).toContain('East Masjid');
    expect(instructions).toContain('America/Toronto');
    expect(instructions).not.toContain('submit_hijri_override');
  });

  it('MASJID_OWNER has this-weeks-schedule, update-iqama-times, temporary-override, eid-and-qiyam, update-masjid-profile prompts', async () => {
    const { prompts } = await ownerClient.listPrompts();
    const names = prompts.map((p) => p.name).sort();
    expect(names).toContain('this-weeks-schedule');
    expect(names).toContain('update-iqama-times');
    expect(names).toContain('temporary-override');
    expect(names).toContain('eid-and-qiyam');
    expect(names).toContain('update-masjid-profile');
    expect(names).not.toContain('moon-sighting-and-eid');
  });

  it('MASJID_EDITOR has this-weeks-schedule, temporary-override, eid-and-qiyam; no update-iqama-times or update-masjid-profile', async () => {
    const { prompts } = await editorClient.listPrompts();
    const names = prompts.map((p) => p.name).sort();
    expect(names).toContain('this-weeks-schedule');
    expect(names).toContain('temporary-override');
    expect(names).toContain('eid-and-qiyam');
    expect(names).not.toContain('update-iqama-times');
    expect(names).not.toContain('update-masjid-profile');
  });

  it('save_iqama_rules_version for partner sets createdBy to mcp:<email> and attributes AuditLog', async () => {
    const res = await ownerClient.callTool({
      name: 'save_iqama_rules_version',
      arguments: {
        rules: DEFAULT_RULE_SET,
        previewId: 'ipv_123456',
        expectedRevision: 2,
        effectiveFrom: '2026-12-11',
        reason: 'Partner adjustment',
      },
    });
    expect(res.isError).toBeFalsy();
    expect(h.iqamaRulesService.createVersion).toHaveBeenCalledWith(
      expect.objectContaining({ previewId: 'ipv_123456' }),
      'mcp:owner@east.com',
      2, // masjidId=2
    );
    expect(h.prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorId: 10,
        actorRole: 'MASJID_OWNER',
        masjidId: 2,
        action: 'IQAMA_RULE_VERSION_CREATED',
      }),
    });
  });

  it('update_masjid_profile validates inputs, invalidates cache, writes AuditLog, strips disallowed fields', async () => {
    // Invalid IANA timezone rejected
    const badTz = await ownerClient.callTool({
      name: 'update_masjid_profile',
      arguments: { timezone: 'Not/ATimezone' },
    });
    expect(badTz.isError).toBe(true);

    // No fields provided rejected
    const noFields = await ownerClient.callTool({
      name: 'update_masjid_profile',
      arguments: {},
    });
    expect(noFields.isError).toBe(true);

    // Valid update
    const ok = await ownerClient.callTool({
      name: 'update_masjid_profile',
      arguments: { name: 'East Masjid Updated', address: '456 New Ave' },
    });
    expect(ok.isError).toBeFalsy();
    expect(h.prisma.masjid.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 2 },
        data: expect.objectContaining({ name: 'East Masjid Updated' }),
      }),
    );
    expect(h.scheduleBuilder.invalidateCache).toHaveBeenCalledWith(
      undefined,
      undefined,
      2,
    );
    expect(h.prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorRole: 'MASJID_OWNER',
        masjidId: 2,
        action: 'MASJID_LOCATION_UPDATED',
      }),
    });
  });

  it('exercises partner read tools scoped to principal.masjidId', async () => {
    const profileRes = await ownerClient.callTool({
      name: 'get_masjid_profile',
      arguments: {},
    });
    expect(profileRes.isError).toBeFalsy();
    const profile = JSON.parse(
      (profileRes.content[0] as { text: string }).text,
    );
    expect(profile.id).toBe(2);
    expect(profile.name).toBe('East Masjid');

    // get_schedule range + validation errors
    const rangeRes = await ownerClient.callTool({
      name: 'get_schedule',
      arguments: { start_date: '2026-12-06', end_date: '2026-12-08' },
    });
    expect(rangeRes.isError).toBeFalsy();
    expect(h.scheduleService.getScheduleForRange).toHaveBeenCalledWith(
      '2026-12-06',
      '2026-12-08',
      2,
    );

    expect(
      (
        await ownerClient.callTool({
          name: 'get_schedule',
          arguments: { date: '2026-12-06', start_date: '2026-12-06' },
        })
      ).isError,
    ).toBe(true);
    expect(
      (
        await ownerClient.callTool({
          name: 'get_schedule',
          arguments: { start_date: '2026-12-06' },
        })
      ).isError,
    ).toBe(true);
    expect(
      (await ownerClient.callTool({ name: 'get_schedule', arguments: {} }))
        .isError,
    ).toBe(true);
    expect(
      (
        await ownerClient.callTool({
          name: 'get_schedule',
          arguments: { start_date: '2026-12-10', end_date: '2026-12-06' },
        })
      ).isError,
    ).toBe(true);
    expect(
      (
        await ownerClient.callTool({
          name: 'get_schedule',
          arguments: { start_date: '2026-01-01', end_date: '2027-02-01' },
        })
      ).isError,
    ).toBe(true);

    // get_iqama_rules (summary, versionId found, versionId missing)
    const rulesRes = await ownerClient.callTool({
      name: 'get_iqama_rules',
      arguments: { versionId: 1 },
    });
    expect(rulesRes.isError).toBeFalsy();
    expect(h.iqamaRulesService.getConfig).toHaveBeenCalledWith(2);

    const missingVer = await ownerClient.callTool({
      name: 'get_iqama_rules',
      arguments: { versionId: 999 },
    });
    expect(missingVer.isError).toBe(true);

    // get_iqama_rules_catalog
    const catalogRes = await ownerClient.callTool({
      name: 'get_iqama_rules_catalog',
      arguments: {},
    });
    expect(catalogRes.isError).toBeFalsy();

    // preview_iqama_rules
    const previewRes = await ownerClient.callTool({
      name: 'preview_iqama_rules',
      arguments: { rules: DEFAULT_RULE_SET, effectiveFrom: '2026-12-11' },
    });
    expect(previewRes.isError).toBeFalsy();
    expect(h.iqamaRulesService.preview).toHaveBeenCalledWith(
      expect.objectContaining({ effectiveFrom: '2026-12-11' }),
      2,
    );

    // get_hijri_status
    const hijriRes = await ownerClient.callTool({
      name: 'get_hijri_status',
      arguments: {},
    });
    expect(hijriRes.isError).toBeFalsy();
    expect(h.calendarOverrideService.getStatus).toHaveBeenCalledWith(
      'America/Toronto',
    );

    // get_eid_prayers
    const eidRes = await ownerClient.callTool({
      name: 'get_eid_prayers',
      arguments: {},
    });
    expect(eidRes.isError).toBeFalsy();
    expect(h.calendarOverrideService.getEidPrayers).toHaveBeenCalledWith(
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      true,
      2,
      'America/Toronto',
    );

    // get_qiyam_config
    const qiyamRes = await ownerClient.callTool({
      name: 'get_qiyam_config',
      arguments: { hijriYear: 1448 },
    });
    expect(qiyamRes.isError).toBeFalsy();
    expect(h.qiyamConfigService.getForYear).toHaveBeenCalledWith(1448, 2);

    // list_overrides
    const overridesRes = await ownerClient.callTool({
      name: 'list_overrides',
      arguments: {},
    });
    expect(overridesRes.isError).toBeFalsy();
    expect(h.overrideService.listOverrides).toHaveBeenCalledWith(2);
  });

  it('exercises partner write tools (overrides, Qiyam, Eid) and partner prompts', async () => {
    // create_or_update_override — missing fields
    expect(
      (
        await editorClient.callTool({
          name: 'create_or_update_override',
          arguments: { prayer: 'fajr' },
        })
      ).isError,
    ).toBe(true);

    // create_or_update_override — create
    const createOv = await editorClient.callTool({
      name: 'create_or_update_override',
      arguments: {
        prayer: 'fajr',
        overrideType: 'FIXED',
        value: '05:45',
        startDate: '2026-12-10',
        endDate: '2026-12-12',
      },
    });
    expect(createOv.isError).toBeFalsy();
    expect(h.overrideService.createOverride).toHaveBeenCalledWith(
      expect.objectContaining({ prayer: 'fajr', value: '05:45' }),
      2,
    );

    // create_or_update_override — update missing fields
    expect(
      (
        await editorClient.callTool({
          name: 'create_or_update_override',
          arguments: { id: 42 },
        })
      ).isError,
    ).toBe(true);

    // create_or_update_override — update
    const updateOv = await editorClient.callTool({
      name: 'create_or_update_override',
      arguments: { id: 42, value: '06:00' },
    });
    expect(updateOv.isError).toBeFalsy();
    expect(h.overrideService.updateOverride).toHaveBeenCalledWith(
      42,
      { value: '06:00' },
      2,
    );

    // soft_delete_override
    const delOv = await editorClient.callTool({
      name: 'soft_delete_override',
      arguments: { id: 42 },
    });
    expect(delOv.isError).toBeFalsy();
    expect(h.overrideService.softDeleteOverride).toHaveBeenCalledWith(42, 2);

    // set_qiyam_config
    const qiyamSet = await editorClient.callTool({
      name: 'set_qiyam_config',
      arguments: { start_time: '02:45', hijriYear: 1448 },
    });
    expect(qiyamSet.isError).toBeFalsy();
    expect(h.qiyamConfigService.upsert).toHaveBeenCalledWith(1448, '02:45', 2);

    // set_eid_prayers
    const eidSet = await editorClient.callTool({
      name: 'set_eid_prayers',
      arguments: {
        type: 'EID_AL_FITR',
        hijriYear: 1448,
        date: '2027-03-10',
        firstPrayerTime: '07:30',
        secondPrayerTime: '09:00',
      },
    });
    expect(eidSet.isError).toBeFalsy();
    expect(h.calendarOverrideService.upsertSpecialPrayer).toHaveBeenCalledWith(
      'EID_AL_FITR',
      1448,
      '2027-03-10',
      [
        { label: '1st Eid Prayer', time: '07:30' },
        { label: '2nd Eid Prayer', time: '09:00' },
      ],
      2,
    );

    // save_iqama_rules_version far-future guard
    const farFuture = await ownerClient.callTool({
      name: 'save_iqama_rules_version',
      arguments: {
        rules: DEFAULT_RULE_SET,
        previewId: 'ipv_123456',
        expectedRevision: 2,
        effectiveFrom: '2028-01-07',
      },
    });
    expect(farFuture.isError).toBe(true);

    // Partner prompts render masjid-specific text
    for (const name of [
      'this-weeks-schedule',
      'update-iqama-times',
      'temporary-override',
      'eid-and-qiyam',
      'update-masjid-profile',
    ]) {
      const prompt = await ownerClient.getPrompt({ name });
      expect(prompt.messages).toHaveLength(1);
      expect((prompt.messages[0].content as { text: string }).text).toContain(
        'East Masjid',
      );
    }
  });
});
