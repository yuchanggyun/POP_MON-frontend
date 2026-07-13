// 실DB 통합(운영 .206/evdm, 조회만). 부트스트랩은 patch-history.int.spec 준거.
// 앵커: 2025=폐쇄연도 사전점검 실측(CP 완성 25유닛·평균리드 17.8일·공정이상 30건)
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { HedDashboardRepository } from './dashboard.repository';

jest.setTimeout(60000);

const stubLogger = (): PinoLogger =>
  ({ setContext: jest.fn(), debug: jest.fn(), error: jest.fn(), info: jest.fn(), warn: jest.fn() }) as unknown as PinoLogger;

describe('hed dashboard repository (int)', () => {
  let app: INestApplication | null = null;
  let repo: HedDashboardRepository;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [MssqlService, HedDashboardRepository, { provide: PinoLogger, useValue: stubLogger() }],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    repo = moduleRef.get(HedDashboardRepository);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('fetchKpi(CP, 2025): 완성 25유닛·평균리드 10~30일·이상 30건 (사전점검 앵커)', async () => {
    const k = await repo.fetchKpi(2, 2025);
    expect(k.shipped).toBe(25);
    expect(k.avgLead).toBeGreaterThan(10);
    expect(k.avgLead).toBeLessThan(30);
    expect(k.errors).toBe(30);
    expect(k.total).toBeGreaterThan(0);
    expect(k.manDays).toBeGreaterThan(0);
  });

  it('fetchKpi(FE, 2026): 완료율 분모>0, 공수>0 (FE는 완성 0 허용)', async () => {
    const k = await repo.fetchKpi(3, 2026);
    expect(k.total).toBeGreaterThan(0);
    expect(k.done).toBeGreaterThan(0);
    expect(k.manDays).toBeGreaterThan(1000);
    expect(k.shipped).toBeGreaterThanOrEqual(0);
  });

  it('fetchTrend(CP, 2026): 당해+전년 행만, mon 1~12', async () => {
    const rows = await repo.fetchTrend(2, 2026);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(['2025', '2026']).toContain(r.yr);
      expect(r.mon).toBeGreaterThanOrEqual(1);
      expect(r.mon).toBeLessThanOrEqual(12);
      expect(r.cnt).toBeGreaterThan(0);
    }
  });

  it('fetchLeadtimeWorst(CP, 2026): ≤5행, 실제LT 내림차순·음수 없음·기종명 해석(_TDAUMinor)', async () => {
    const rows = await repo.fetchLeadtimeWorst(2, 2026, 5);
    expect(rows.length).toBeLessThanOrEqual(5);
    expect(rows.length).toBeGreaterThan(0);
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i].actLeadDays! <= rows[i - 1].actLeadDays!).toBe(true);
    }
    for (const r of rows) {
      expect(r.actLeadDays).toBeGreaterThanOrEqual(0);
      expect((r.modelName ?? '').length).toBeGreaterThan(0); // 기종명 디코딩 (CP77CS 등)
    }
  });

  it('fetchProcErrorTypes(CP, 2025): 합계 30건, 유형명 디코딩(결품 등 비공백)', async () => {
    const rows = await repo.fetchProcErrorTypes(2, 2025, 5);
    const sum = rows.reduce((a, r) => a + r.cnt, 0);
    expect(sum).toBe(30);
    for (const r of rows) {
      expect(typeof r.typeName).toBe('string');
      expect((r.typeName ?? '').length).toBeGreaterThan(0);
      expect(r.ratio).toBeGreaterThan(0);
    }
  });
});
