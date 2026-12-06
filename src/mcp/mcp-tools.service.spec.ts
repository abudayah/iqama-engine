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

  const prisma: any = {
    masjid: {
      findUnique: vi.fn(async ({ where: { id } }) =>
        id === 1 ? masjid1 : id === 2 ? masjid2 : null,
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

  it('pins save_iqama_rules_version to masjidId=1, guards far-future dates, logs AuditLog, and returns live schedule', async () => {
    const farFuture = await client.callTool({
      name: 'save_iqama_rules_version',
      arguments: {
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
  });

  it('invalidates global epoch 0 on submit_hijri_override and uses canonical Eid labels', async () => {
    const res = await client.callTool({
      name: 'submit_hijri_override',
      arguments: {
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

  it('pins set_qiyam_config and set_eid_prayers to masjidId=1, invalidates cache, and logs AuditLog', async () => {
    const qiyamRes = await client.callTool({
      name: 'set_qiyam_config',
      arguments: { start_time: '02:30' },
    });
    expect(qiyamRes.isError).toBeFalsy();
    expect(h.qiyamConfigService.upsert).toHaveBeenCalledWith(1448, '02:30', 1);
    expect(h.scheduleBuilder.invalidateCache).toHaveBeenCalledWith(
      undefined,
      undefined,
      1,
    );
    expect(h.prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorRole: 'MCP_SUPERADMIN',
        masjidId: 1,
        action: 'QIYAM_UPDATED',
      }),
    });

    const eidRes = await client.callTool({
      name: 'set_eid_prayers',
      arguments: {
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
      1,
    );
    expect(h.prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorRole: 'MCP_SUPERADMIN',
        masjidId: 1,
        action: 'EID_PRAYERS_UPDATED',
      }),
    });
  });

  it('handles create_or_update_override and soft_delete_override with masjidId=1 pinning and AuditLog', async () => {
    const badOffset = await client.callTool({
      name: 'create_or_update_override',
      arguments: {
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
        prayer: 'fajr',
        overrideType: 'FIXED',
        value: '05:45',
        startDate: '2026-12-10',
        endDate: '2026-12-12',
      },
    });
    expect(created.isError).toBeFalsy();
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
      arguments: { id: 42, value: '06:00' },
    });
    expect(updated.isError).toBeFalsy();
    expect(h.overrideService.updateOverride).toHaveBeenCalledWith(
      42,
      { value: '06:00' },
      1,
    );

    const deleted = await client.callTool({
      name: 'soft_delete_override',
      arguments: { id: 42 },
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
