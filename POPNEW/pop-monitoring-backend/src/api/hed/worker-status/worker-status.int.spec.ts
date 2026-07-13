// 실DB 통합(운영 .206/evdm, 조회만). 앵커: 2026-06 FE 인원투입 합 4,790.5h (2026-07-13 실측)
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { HedWorkerStatusRepository, ROW_LIMIT } from './worker-status.repository';

jest.setTimeout(60000);

const stubLogger = (): PinoLogger =>
  ({ setContext: jest.fn(), debug: jest.fn(), error: jest.fn(), info: jest.fn(), warn: jest.fn() }) as unknown as PinoLogger;

describe('hed worker-status repository (int)', () => {
  let app: INestApplication | null = null;
  let repo: HedWorkerStatusRepository;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [MssqlService, HedWorkerStatusRepository, { provide: PinoLogger, useValue: stubLogger() }],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    repo = moduleRef.get(HedWorkerStatusRepository);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('FE 2026-06: 분합계 4700~4900h 구간·인원 1~40·행>0 (실측 앵커 4,790.5h)', async () => {
    const r = await repo.fetchWorkerStatus(3, '20260601', '20260630');
    expect(r.summary.totalMinutes / 60).toBeGreaterThan(4700);
    expect(r.summary.totalMinutes / 60).toBeLessThan(4900);
    expect(r.summary.workMinutes).toBeLessThanOrEqual(r.summary.totalMinutes);
    expect(r.summary.totalWorkers).toBeGreaterThan(0);
    expect(r.summary.totalWorkers).toBeLessThanOrEqual(40);
    expect(r.summary.activeWorkers).toBeLessThanOrEqual(r.summary.totalWorkers);
    expect(r.rows.length).toBeGreaterThan(0);
    expect(r.rows.length).toBeLessThanOrEqual(ROW_LIMIT + 1);
  });

  it('FE 2026-06 행: 상태명 디코딩·작업자명 해석·호기 존재·정렬(일자 내림차순)', async () => {
    const r = await repo.fetchWorkerStatus(3, '20260601', '20260630');
    const KNOWN = ['작업시작', '작업중단', '자동종료', '작업완료', '비가동'];
    expect(r.rows.some((x) => KNOWN.includes(x.workStatusName))).toBe(true);
    expect(r.rows.some((x) => x.empName.length > 0)).toBe(true);
    expect(r.rows.some((x) => x.serialNo.length > 0)).toBe(true);
    expect(r.rows.some((x) => x.procTypeName.length > 0)).toBe(true);
    for (let i = 1; i < r.rows.length; i++) {
      expect(r.rows[i].workingDate <= r.rows[i - 1].workingDate).toBe(true);
    }
  });

  it('CP·AT 2026-06 커버리지: rows > 0', async () => {
    const cp = await repo.fetchWorkerStatus(2, '20260601', '20260630');
    const at = await repo.fetchWorkerStatus(4, '20260601', '20260630');
    expect(cp.rows.length).toBeGreaterThan(0);
    expect(at.rows.length).toBeGreaterThan(0);
  });

  it('byProcType: 분합계 ≈ summary.workMinutes', async () => {
    const r = await repo.fetchWorkerStatus(3, '20260601', '20260630');
    const sum = r.byProcType.reduce((a, p) => a + p.workMinutes, 0);
    expect(sum).toBe(r.summary.workMinutes);
  });
});
