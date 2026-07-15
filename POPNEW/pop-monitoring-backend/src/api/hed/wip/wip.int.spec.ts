// 실DB 통합(운영 .206/evdm, 조회만). 앵커: 2026-07-13 실측 live CP 57/FE 43/AT 64, 위치 15/30/9
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { HedWipRepository } from './wip.repository';

jest.setTimeout(120000);

const stubLogger = (): PinoLogger =>
  ({ setContext: jest.fn(), debug: jest.fn(), error: jest.fn(), info: jest.fn(), warn: jest.fn() }) as unknown as PinoLogger;

describe('hed wip repository (int)', () => {
  let app: INestApplication | null = null;
  let repo: HedWipRepository;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [MssqlService, HedWipRepository, { provide: PinoLogger, useValue: stubLogger() }],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    repo = moduleRef.get(HedWipRepository);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('FE(BizUnit2/FactUnit3): 위치 30개 고정, 유닛>0, staleDays≥0·내림차순, 날짜형식 YYYYMMDD', async () => {
    const r = await repo.fetchWip(2, 3);
    expect(r.locs).toHaveLength(30);
    expect(r.locs.every((l) => l.procLocName.startsWith('FE_'))).toBe(true);
    expect(r.units.length).toBeGreaterThan(0);
    expect(r.units.every((u) => u.staleDays >= 0)).toBe(true);
    expect(r.units.every((u) => /^\d{8}$/.test(u.lastActDate))).toBe(true);
    for (let i = 1; i < r.units.length; i++) {
      expect(r.units[i].staleDays <= r.units[i - 1].staleDays).toBe(true);
    }
  });

  it('FE 프론티어: 위치는 FE 위치 집합 또는 null, live(≤60일) 유닛 10~150(앵커 43)', async () => {
    const r = await repo.fetchWip(2, 3);
    const locSet = new Set(r.locs.map((l) => l.procLocSeq));
    expect(r.units.every((u) => u.procLocSeq == null || locSet.has(u.procLocSeq))).toBe(true);
    const live = r.units.filter((u) => u.staleDays <= 60).length;
    expect(live).toBeGreaterThanOrEqual(10);
    expect(live).toBeLessThanOrEqual(150);
    expect(r.units.some((u) => u.serialNo.length > 0)).toBe(true);
    expect(r.units.some((u) => u.model.length > 0)).toBe(true);
  });

  it('CP(1/2): 위치 15개 고정, live 유닛 10~150(앵커 57)', async () => {
    const r = await repo.fetchWip(1, 2);
    expect(r.locs).toHaveLength(15);
    const live = r.units.filter((u) => u.staleDays <= 60).length;
    expect(live).toBeGreaterThanOrEqual(10);
    expect(live).toBeLessThanOrEqual(150);
  });

  it('AT(5/4): 위치 9개 고정, live 유닛 10~200(앵커 64), 로트번호(prodPlanNo) 존재', async () => {
    const r = await repo.fetchWip(5, 4);
    expect(r.locs).toHaveLength(9);
    const live = r.units.filter((u) => u.staleDays <= 60);
    expect(live.length).toBeGreaterThanOrEqual(10);
    expect(live.length).toBeLessThanOrEqual(200);
    expect(live.some((u) => u.prodPlanNo.startsWith('AT'))).toBe(true);
  });

  it('중복 없음: 호기당 프론티어 행 1개', async () => {
    const r = await repo.fetchWip(2, 3);
    const seqs = r.units.map((u) => u.prodPlanSeq);
    expect(new Set(seqs).size).toBe(seqs.length);
  });

  // AT는 유일한 팬아웃 가능 조인(LEFT JOIN _TPDMPSDailyProdPlan → 로트번호)이 실질 의미를 갖는 사업부
  it('중복 없음(AT): MPS 조인 팬아웃 시 로트 카드 복제 안 됨', async () => {
    const r = await repo.fetchWip(5, 4);
    const seqs = r.units.map((u) => u.prodPlanSeq);
    expect(new Set(seqs).size).toBe(seqs.length);
  });
});
