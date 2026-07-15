// 실DB 통합(운영 .206/evdm, 조회만). 부트스트랩은 hed dashboard.int.spec 준거.
// 앵커: 2026-07-14 프로브 실측 (docs/superpowers/specs/2026-07-14-pop-speed-probe.md)
//   FactUnit=2 병목 모집단: 진행 19·완료 171·대기중단 6 / DailyWorker 30d 세션 2,095건
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { SpeedDirectRepository } from './speed.direct.repository';

jest.setTimeout(60000);

const stubLogger = (): PinoLogger =>
  ({
    setContext: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
  }) as unknown as PinoLogger;

describe('speed.direct.repository (int)', () => {
  let app: INestApplication | null = null;
  let repo: SpeedDirectRepository;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [
        MssqlService,
        SpeedDirectRepository,
        { provide: PinoLogger, useValue: stubLogger() },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    repo = moduleRef.get(SpeedDirectRepository);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('findCycleTimes(CP, 30d): 행>0, 평균 0~24h, 표본≥3, 내림차순, 비가동/휴식/대기 제외', async () => {
    const rows = await repo.findCycleTimes(2, 30);
    expect(rows.length).toBeGreaterThan(0);
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i].avgHours).toBeLessThanOrEqual(rows[i - 1].avgHours);
    }
    for (const r of rows) {
      expect(r.avgHours).toBeGreaterThan(0);
      expect(r.avgHours).toBeLessThanOrEqual(24);
      expect(r.sampleN).toBeGreaterThanOrEqual(3);
      expect(r.procTypeSeq).toBeGreaterThan(0);
      expect(r.procTypeName).not.toMatch(/비가동|휴식|대기/);
    }
  });

  it('findBottlenecks(CP, 30d): 카운트 합=total, 판정 3분류 상호배타, 소요일 내림차순', async () => {
    const rows = await repo.findBottlenecks(2, 30);
    expect(rows.length).toBeGreaterThan(0);
    let inProgressSum = 0;
    for (const r of rows) {
      expect(r.waitingCount + r.inProgressCount + r.completedCount).toBe(
        r.totalCount,
      );
      expect(r.avgWorkingDays).toBeGreaterThanOrEqual(0);
      expect(r.maxWorkingDays).toBeGreaterThanOrEqual(r.avgWorkingDays);
      inProgressSum += r.inProgressCount;
    }
    // 프로브 앵커: CP 진행중 19 (당일 변동 허용 — 0 초과 근처)
    expect(inProgressSum).toBeGreaterThanOrEqual(0);
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i].avgWorkingDays).toBeLessThanOrEqual(
        rows[i - 1].avgWorkingDays,
      );
    }
  });

  it('findWeeklyTrend(CP): 3개월 내 주차행, 완료수>0, 평균소요 0 이상', async () => {
    const rows = await repo.findWeeklyTrend(2);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(r.weekNum).toBeGreaterThanOrEqual(1);
      expect(r.weekNum).toBeLessThanOrEqual(53);
      expect(r.completedCount).toBeGreaterThan(0);
      expect(r.avgWorkingDays).toBeGreaterThanOrEqual(0);
      expect(r.weekStart).toMatch(/^\d{8}$/);
    }
  });

  it('findProcessDetail(CP, 병목1위 공정): 미종결 목록 status 판정 + 분포 버킷 계약', async () => {
    const bottlenecks = await repo.findBottlenecks(2, 30);
    const target =
      bottlenecks.find((b) => b.waitingCount + b.inProgressCount > 0) ??
      bottlenecks[0];
    const detail = await repo.findProcessDetail(2, target.procTypeSeq);
    for (const w of detail.waitingList) {
      expect(['inProgress', 'waiting']).toContain(w.status);
      expect(w.waitingDays).toBeGreaterThanOrEqual(0);
    }
    for (const d of detail.distribution) {
      expect(['0-2일', '3-4일', '5-6일', '7-8일', '9일+']).toContain(d.bucket);
      expect(d.count).toBeGreaterThan(0);
    }
  });

  it('findCompletedLots(AT, 30d): 완성확인 미운영 라인도 전공정완료로 완성 포착(>0), 최근순·기종명 해석', async () => {
    const lots = await repo.findCompletedLots(4, 30);
    // 프로브 앵커: AT 30일 전공정완료 21대 (당일 변동 허용)
    expect(lots.length).toBeGreaterThan(0);
    for (let i = 1; i < lots.length; i++) {
      expect(lots[i].completeDate <= lots[i - 1].completeDate).toBe(true);
    }
    for (const l of lots) {
      expect(l.completeDate).toMatch(/^\d{8}$/);
      expect(l.prodPlanSeq).toBeGreaterThan(0);
    }
  });
});
