// src/api/hed/dashboard/dashboard-at.int.spec.ts
// 실DB 통합(운영 .206/evdm, 조회만). 앵커: 2026-07-13 세션 실측 —
// 계획수량 2026 ≥ 1,605(POP실적 보유 로트 기준 실측; MPS 전체는 그 이상일 수 있음),
// 로트 ≥ 193, 공정이상 ≥ 2, 공수 > 300 M/D, 로트 평균 리드타임 한 자릿수~수십 일.
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { HedAtDashboardRepository } from './dashboard-at.repository';

jest.setTimeout(120000);

const stubLogger = (): PinoLogger =>
  ({ setContext: jest.fn(), debug: jest.fn(), error: jest.fn(), info: jest.fn(), warn: jest.fn() }) as unknown as PinoLogger;

const ymd = (d: Date): string =>
  `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;

describe('hed AT dashboard repository (int)', () => {
  let app: INestApplication | null = null;
  let repo: HedAtDashboardRepository;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [MssqlService, HedAtDashboardRepository, { provide: PinoLogger, useValue: stubLogger() }],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    repo = moduleRef.get(HedAtDashboardRepository);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('fetchKpi(2026): 계획수량·로트 분해 정합 (done+active+waiting = total)', async () => {
    const k = await repo.fetchKpi(2026);
    expect(k.planQty).toBeGreaterThanOrEqual(1605);
    expect(k.lotsTotal).toBeGreaterThanOrEqual(193);
    expect(k.lotsDone + k.lotsActive + k.lotsWaiting).toBe(k.lotsTotal);
    expect(k.doneQty).toBeGreaterThanOrEqual(0);
    expect(k.errors).toBeGreaterThanOrEqual(2);
    expect(k.manDays).toBeGreaterThan(300);
    if (k.avgLotLead != null) {
      expect(k.avgLotLead).toBeGreaterThanOrEqual(0);
      expect(k.avgLotLead).toBeLessThan(120);
    }
    expect(k.doneQty).toBeGreaterThanOrEqual(932);
    expect(k.lotsDone).toBeGreaterThanOrEqual(141);
  });

  it('fetchKpi(2025): 계획수량 ≥ 1,771 (실측 하한)·공수 > 500', async () => {
    const k = await repo.fetchKpi(2025);
    expect(k.planQty).toBeGreaterThanOrEqual(1771);
    expect(k.manDays).toBeGreaterThan(500);
  });

  it('fetchTrend(2026): 당해+전년 행만, mon 1~12, 수량 > 0', async () => {
    const rows = await repo.fetchTrend(2026);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(['2025', '2026']).toContain(r.yr);
      expect(r.mon).toBeGreaterThanOrEqual(1);
      expect(r.mon).toBeLessThanOrEqual(12);
      expect(r.cnt).toBeGreaterThan(0);
    }
    // 2025 상반기(POP 가동 전) 완성 귀속 없음
    for (const r of rows.filter((x) => x.yr === '2025')) {
      expect(r.mon).toBeGreaterThanOrEqual(7);
    }
  });

  it('fetchLeadtimeWorst(2026, 5): ≤5행·actDays 내림차순·기종명(EHB*) 해석', async () => {
    const rows = await repo.fetchLeadtimeWorst(2026, 5);
    expect(rows.length).toBeLessThanOrEqual(5);
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i].actDays! <= rows[i - 1].actDays!).toBe(true);
    }
    for (const r of rows) {
      expect(r.actDays).toBeGreaterThanOrEqual(0);
      expect(r.lots).toBeGreaterThan(0);
      expect((r.modelName ?? '').length).toBeGreaterThan(0);
    }
  });

  it('fetchDelayedLots: ≤5행·delayDays ≥ 1 내림차순·미완료만', async () => {
    const today = ymd(new Date());
    const cut = ymd(new Date(Date.now() - 60 * 24 * 3600 * 1000));
    const rows = await repo.fetchDelayedLots(today, cut, 5);
    expect(rows.length).toBeLessThanOrEqual(5);
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i].delayDays <= rows[i - 1].delayDays).toBe(true);
    }
    for (const r of rows) {
      expect(r.delayDays).toBeGreaterThanOrEqual(1);
      expect(r.prodPlanNo.length).toBeGreaterThan(0);
      if (r.planQty > 0) expect(r.doneQty).toBeLessThan(r.planQty);
    }
  });
});
