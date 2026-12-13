import { createHash } from 'crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';
import { DEFAULT_RULE_SET } from './../src/iqama-rules/iqama-rules.seed';

const mockMasjid1 = {
  id: 1,
  slug: 'masjid-al-hidayah',
  name: 'Masjid al-Hidayah',
  address: '2626 Kingsway Ave, Port Coquitlam, BC',
  themeColor: '#465fff',
  isActive: true,
  status: 'ACTIVE',
  latitude: 49.2652047,
  longitude: -122.7878735,
  timezone: 'America/Vancouver',
};

const mockMasjid2 = {
  id: 2,
  slug: 'al-noor-masjid',
  name: 'Al-Noor Masjid',
  address: '100 Main St, Toronto, ON',
  themeColor: '#1a7f37',
  isActive: true,
  status: 'ACTIVE',
  latitude: 43.6532,
  longitude: -79.3832,
  timezone: 'America/Toronto',
};

const PARTNER_OAUTH_TOKEN = 'iqm_at_partner_e2e_token_0123456789abcdef';
const PARTNER_OAUTH_TOKEN_HASH = createHash('sha256')
  .update(PARTNER_OAUTH_TOKEN)
  .digest('hex');

/**
 * Mock PrismaService — returns empty overrides so no DB connection is needed.
 */
const mockPrismaService = {
  masjid: {
    findUnique: vi.fn(({ where }: { where?: { id?: number } } = {}) =>
      Promise.resolve(where?.id === 2 ? mockMasjid2 : mockMasjid1),
    ),
    findMany: vi.fn().mockResolvedValue([mockMasjid1, mockMasjid2]),
    update: vi.fn(({ data }: { data: Record<string, unknown> }) =>
      Promise.resolve({ ...mockMasjid2, ...data }),
    ),
  },
  mcpOAuthToken: {
    findUnique: vi.fn(({ where }: { where?: { accessTokenHash?: string } }) => {
      if (where?.accessTokenHash !== PARTNER_OAUTH_TOKEN_HASH) {
        return Promise.resolve(null);
      }
      return Promise.resolve({
        id: 42,
        clientId: 'mcp_partner_client',
        scope: 'mcp:partner',
        revokedAt: null,
        accessExpiresAt: new Date(Date.now() + 3600_000),
        adminAccount: {
          id: 20,
          email: 'owner@alnoor.ca',
          role: 'MASJID_OWNER',
          isActive: true,
          masjidId: 2,
          masjid: mockMasjid2,
        },
      });
    }),
    update: vi.fn().mockResolvedValue({}),
  },
  override: {
    findMany: vi.fn().mockResolvedValue([]),
  },
  $queryRaw: vi.fn().mockResolvedValue([]),
  specialPrayer: { findMany: vi.fn().mockResolvedValue([]) },
  calendarOverride: {
    findMany: vi.fn().mockResolvedValue([]),
    findUnique: vi.fn().mockResolvedValue(null),
  },
  adhanConfigVersion: { findMany: vi.fn().mockResolvedValue([]) },
  adhanConfigPeriod: { findMany: vi.fn().mockResolvedValue([]) },
  iqamaRuleVersion: {
    findMany: vi.fn().mockResolvedValue([
      {
        id: 1,
        effectiveFrom: '2026-11-13',
        settings: JSON.stringify(DEFAULT_RULE_SET),
        reason: null,
        createdBy: 'test',
        createdAt: new Date(),
      },
    ]),
  },
  qiyamConfig: { findUnique: vi.fn().mockResolvedValue(null) },
  auditLog: { create: vi.fn().mockResolvedValue({ id: 1 }) },
  $connect: vi.fn(),
  $disconnect: vi.fn(),
};

describe('GET /api/v1/schedule (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrismaService)
      .compile();

    app = moduleFixture.createNestApplication();
    // Mirror the global ValidationPipe from main.ts
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: false,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  /**
   * Task 18.1 — Integration test: GET /api/v1/schedule?date=YYYY-MM-DD
   * returns a valid DailySchedule.
   *
   * Validates: Requirements 8.2, 9.1, 9.2, 9.3
   */
  it('returns 200 with a valid DailySchedule for a specific date', async () => {
    const TIME_PATTERN = /^\d{2}:\d{2}$/;
    const TEST_DATE = '2025-06-15';

    const response = await request(app.getHttpServer())
      .get(`/api/v1/schedule?date=${TEST_DATE}`)
      .expect(200);

    const body = response.body;

    // --- Top-level required fields ---
    expect(body).toHaveProperty('date', TEST_DATE);
    expect(body).toHaveProperty('day_of_week');
    expect(typeof body.day_of_week).toBe('string');
    expect(body.day_of_week.length).toBeGreaterThan(0);

    expect(body).toHaveProperty('is_dst');
    expect(typeof body.is_dst).toBe('boolean');

    // --- Prayer entries ---
    const prayers = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
    for (const prayer of prayers) {
      expect(body).toHaveProperty(prayer);
      const entry = body[prayer];

      expect(entry).toHaveProperty('azan');
      expect(entry).toHaveProperty('iqama');

      expect(entry.azan).toMatch(TIME_PATTERN);
      expect(entry.iqama).toMatch(TIME_PATTERN);
    }

    // --- Metadata ---
    expect(body).toHaveProperty('metadata');
    expect(body.metadata).toHaveProperty('calculation_method', 'ISNA');
    expect(body.metadata).toHaveProperty('has_overrides', false);
  });

  /**
   * Task 18.2 — Integration test: GET /api/v1/schedule?start_date=...&end_date=...
   * returns correct array length and contiguous date sequence.
   *
   * Validates: Requirements 8.3
   */
  it('returns correct array length and contiguous dates for a date range', async () => {
    const START_DATE = '2025-06-10';
    const END_DATE = '2025-06-15';
    const EXPECTED_COUNT = 6; // 10, 11, 12, 13, 14, 15

    const response = await request(app.getHttpServer())
      .get(`/api/v1/schedule?start_date=${START_DATE}&end_date=${END_DATE}`)
      .expect(200);

    const body: Array<{ date: string }> = response.body;

    expect(Array.isArray(body)).toBe(true);
    expect(body).toHaveLength(EXPECTED_COUNT);

    // Verify contiguous ascending date sequence
    for (let i = 0; i < body.length; i++) {
      const expectedDate = new Date(START_DATE);
      expectedDate.setUTCDate(expectedDate.getUTCDate() + i);
      const expectedDateStr = expectedDate.toISOString().substring(0, 10);
      expect(body[i].date).toBe(expectedDateStr);
    }
  });

  /**
   * Task 18.3 — Integration tests for all 400 error cases.
   *
   * Validates: Requirements 8.4, 8.5, 8.6
   */
  describe('400 error cases', () => {
    it('returns 400 when date and start_date are both provided', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/schedule?date=2025-06-15&start_date=2025-06-10')
        .expect(400);
      expect(response.body.message).toBe(
        "Cannot use 'date' together with 'start_date' or 'end_date'",
      );
    });

    it('returns 400 when date and end_date are both provided', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/schedule?date=2025-06-15&end_date=2025-06-20')
        .expect(400);
      expect(response.body.message).toBe(
        "Cannot use 'date' together with 'start_date' or 'end_date'",
      );
    });

    it('returns 400 when no parameters are provided', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/schedule')
        .expect(400);
      expect(response.body.message).toBe(
        "Provide either 'date' or both 'start_date' and 'end_date'",
      );
    });

    it('returns 400 when only start_date is provided', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/schedule?start_date=2025-06-10')
        .expect(400);
      expect(response.body.message).toBe(
        "'start_date' and 'end_date' must be provided together",
      );
    });

    it('returns 400 when only end_date is provided', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/schedule?end_date=2025-06-15')
        .expect(400);
      expect(response.body.message).toBe(
        "'start_date' and 'end_date' must be provided together",
      );
    });

    it('returns 400 when date format is invalid', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/schedule?date=15-06-2025')
        .expect(400);
      // ValidationPipe returns an array of messages for format errors
      const messages: string[] = Array.isArray(response.body.message)
        ? response.body.message
        : [response.body.message];
      expect(messages.some((m) => m.includes('YYYY-MM-DD'))).toBe(true);
    });

    it('returns 400 when start_date is after end_date', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/schedule?start_date=2025-06-20&end_date=2025-06-10')
        .expect(400);
      expect(response.body.message).toBe(
        "'start_date' must not be after 'end_date'",
      );
    });
  });

  /**
   * Prayer Time Accuracy Tests
   *
   * Validates: Core invariants and accuracy
   * - Iqama must always be >= Azan (critical invariant)
   * - Each day uses its own astronomical times
   */
  describe('Prayer time accuracy', () => {
    it('should ensure Iqama >= Azan for all prayers (critical invariant)', async () => {
      // Test a full week to ensure no day has Iqama before Azan
      const START_DATE = '2026-05-01';
      const END_DATE = '2026-05-07';

      const response = await request(app.getHttpServer())
        .get(`/api/v1/schedule?start_date=${START_DATE}&end_date=${END_DATE}`)
        .expect(200);

      const schedules = response.body;
      const prayers = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;

      for (const schedule of schedules) {
        for (const prayer of prayers) {
          const azan = schedule[prayer].azan;
          const iqama = schedule[prayer].iqama;

          // Convert HH:mm to minutes for comparison
          const [azanHour, azanMin] = azan.split(':').map(Number);
          const [iqamaHour, iqamaMin] = iqama.split(':').map(Number);
          const azanMinutes = azanHour * 60 + azanMin;
          const iqamaMinutes = iqamaHour * 60 + iqamaMin;

          expect(iqamaMinutes).toBeGreaterThanOrEqual(azanMinutes);

          // If this fails, it means Iqama is before Azan
          if (iqamaMinutes < azanMinutes) {
            throw new Error(
              `${schedule.date} ${prayer}: Iqama (${iqama}) is before Azan (${azan})`,
            );
          }
        }
      }
    });

    it('should use each day own astronomical times', async () => {
      const FRIDAY = '2026-05-01';
      const SATURDAY = '2026-05-02';

      const fridayResponse = await request(app.getHttpServer())
        .get(`/api/v1/schedule?date=${FRIDAY}`)
        .expect(200);

      const saturdayResponse = await request(app.getHttpServer())
        .get(`/api/v1/schedule?date=${SATURDAY}`)
        .expect(200);

      const friday = fridayResponse.body;
      const saturday = saturdayResponse.body;

      // Azan times should be different (each day uses its own astronomical times)
      // At least one prayer should have different Azan times
      const azanDifferences = [
        friday.fajr.azan !== saturday.fajr.azan,
        friday.asr.azan !== saturday.asr.azan,
        friday.maghrib.azan !== saturday.maghrib.azan,
        friday.isha.azan !== saturday.isha.azan,
      ];

      const hasDifferences = azanDifferences.some((diff) => diff);
      expect(hasDifferences).toBe(true);
    });
  });
});

describe('POST /api/v1/mcp (e2e)', () => {
  const MCP_TOKEN = 'mcp-e2e-superadmin-token-0123456789abcdef';
  const prevMcpToken = process.env.MCP_SUPERADMIN_TOKEN;
  const prevAdminPass = process.env.ADMIN_PASSWORD;
  let app: INestApplication;

  beforeAll(async () => {
    process.env.MCP_SUPERADMIN_TOKEN = MCP_TOKEN;
    process.env.ADMIN_PASSWORD = 'different-e2e-admin-password';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrismaService)
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: false,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    if (prevMcpToken === undefined) {
      delete process.env.MCP_SUPERADMIN_TOKEN;
    } else {
      process.env.MCP_SUPERADMIN_TOKEN = prevMcpToken;
    }
    if (prevAdminPass === undefined) {
      delete process.env.ADMIN_PASSWORD;
    } else {
      process.env.ADMIN_PASSWORD = prevAdminPass;
    }
  });

  const postMcp = (body: Record<string, unknown>) =>
    request(app.getHttpServer())
      .post('/api/v1/mcp')
      .set('Authorization', `Bearer ${MCP_TOKEN}`)
      .set('Accept', 'application/json, text/event-stream')
      .send(body);

  it('rejects unauthenticated requests with 401 and returns 405 with Allow: POST on GET/DELETE', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .send({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} })
      .expect(401);

    const getRes = await request(app.getHttpServer())
      .get('/api/v1/mcp')
      .set('Authorization', `Bearer ${MCP_TOKEN}`)
      .expect(405);
    expect(getRes.headers['allow']).toBe('POST');

    const delRes = await request(app.getHttpServer())
      .delete('/api/v1/mcp')
      .set('Authorization', `Bearer ${MCP_TOKEN}`)
      .expect(405);
    expect(delRes.headers['allow']).toBe('POST');

    // StreamableHTTPServerTransport requires Accept: application/json, text/event-stream
    await request(app.getHttpServer())
      .post('/api/v1/mcp')
      .set('Authorization', `Bearer ${MCP_TOKEN}`)
      .set('Accept', 'application/json')
      .send({ jsonrpc: '2.0', id: 99, method: 'tools/list', params: {} })
      .expect(406);
  });

  it('supports initialize (with instructions), tools/list, tools/call, prompts/list, and prompts/get', async () => {
    const initRes = await postMcp({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'e2e-client', version: '1.0.0' },
      },
    }).expect(200);
    expect(initRes.body.result.instructions).toContain('Platform Superadmin');
    expect(initRes.body.result.instructions).toContain('Markdown');

    const toolsRes = await postMcp({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/list',
      params: {},
    }).expect(200);
    expect(toolsRes.body.result.tools).toHaveLength(15);

    const callRes = await postMcp({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: 'get_schedule',
        arguments: { date: '2026-12-06' },
      },
    }).expect(200);
    expect(callRes.body.result.isError).toBeFalsy();
    const dayPayload = JSON.parse(callRes.body.result.content[0].text);
    expect(dayPayload.day.date).toBe('2026-12-06');
    expect(dayPayload.day.prayers.dhuhr.iqama12h).toBe('1:45 PM');

    const promptsRes = await postMcp({
      jsonrpc: '2.0',
      id: 4,
      method: 'prompts/list',
      params: {},
    }).expect(200);
    expect(promptsRes.body.result.prompts).toHaveLength(4);

    const promptGetRes = await postMcp({
      jsonrpc: '2.0',
      id: 5,
      method: 'prompts/get',
      params: { name: 'this-weeks-schedule' },
    }).expect(200);
    expect(promptGetRes.body.result.messages).toHaveLength(1);
  });

  it('scopes partner OAuth Bearer token to partner masjid with non-destructive tools only', async () => {
    const postPartnerMcp = (body: Record<string, unknown>) =>
      request(app.getHttpServer())
        .post('/api/v1/mcp')
        .set('Authorization', `Bearer ${PARTNER_OAUTH_TOKEN}`)
        .set('Accept', 'application/json, text/event-stream')
        .send(body);

    const initRes = await postPartnerMcp({
      jsonrpc: '2.0',
      id: 10,
      method: 'initialize',
      params: {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'partner-client', version: '1.0.0' },
      },
    }).expect(200);
    expect(initRes.body.result.instructions).toContain('Al-Noor Masjid');
    expect(initRes.body.result.instructions).toContain('America/Toronto');
    expect(initRes.body.result.instructions).not.toContain('Masjid al-Hidayah');

    const toolsRes = await postPartnerMcp({
      jsonrpc: '2.0',
      id: 11,
      method: 'tools/list',
      params: {},
    }).expect(200);
    const tools: Array<{
      name: string;
      inputSchema?: { properties?: Record<string, unknown> };
    }> = toolsRes.body.result.tools;
    const toolNames = tools.map((t) => t.name);
    expect(toolNames).toContain('get_masjid_profile');
    expect(toolNames).toContain('update_masjid_profile');
    expect(toolNames).not.toContain('list_masjids');
    expect(toolNames).not.toContain('submit_hijri_override');
    // Partner tools must never expose masjidId input parameter
    for (const tool of tools) {
      expect(tool.inputSchema?.properties).not.toHaveProperty('masjidId');
    }

    const profileRes = await postPartnerMcp({
      jsonrpc: '2.0',
      id: 12,
      method: 'tools/call',
      params: {
        name: 'get_masjid_profile',
        arguments: {},
      },
    }).expect(200);
    expect(profileRes.body.result.isError).toBeFalsy();
    const profilePayload = JSON.parse(profileRes.body.result.content[0].text);
    expect(profilePayload.id).toBe(2);
    expect(profilePayload.name).toBe('Al-Noor Masjid');
    expect(profilePayload).not.toHaveProperty('logoKey');
  });
});
