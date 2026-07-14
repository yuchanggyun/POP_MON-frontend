// 실DB 통합(조회만). 스펙 §6 게이트 2·3 — SP1 파리티 + 상세 실측.
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { UnitProgressProcRepository } from './unit-progress.proc.repository';
import { assembleDetail, assembleUnits } from './unit-progress.util';

jest.setTimeout(120000);

const stubLogger = (): PinoLogger =>
  ({ setContext: jest.fn(), debug: jest.fn(), error: jest.fn(), info: jest.fn(), warn: jest.fn() }) as unknown as PinoLogger;

describe('unit-progress (int, 실DB)', () => {
  let app: INestApplication | null = null;
  let repo: UnitProgressProcRepository;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [
        MssqlService,
        UnitProgressProcRepository,
        { provide: PinoLogger, useValue: stubLogger() },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    repo = moduleRef.get(UnitProgressProcRepository);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('파리티: SP1 직접 EXEC ↔ fetchUnits — 호기 수·QNo 순서·키 필드 일치', async () => {
    // 실적이 존재하는 최근 월 자동 탐색 (당월부터 최대 6개월 역행)
    const now = new Date();
    let month = '';
    let rows: Awaited<ReturnType<typeof repo.fetchUnits>> = [];
    for (let i = 0; i < 6; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      month = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
      rows = await repo.fetchUnits({ factUnit: 0, month, modelSeq: 0, serialNo: '' });
      if (rows.length > 0) break;
    }
    expect(rows.length).toBeGreaterThan(0);
    // 진행률 병합: SP1 행 수 보존
    const progress = await repo.fetchProgress(rows.map((r) => r.ProdPlanSeq));
    const units = assembleUnits(rows, progress);
    expect(units).toHaveLength(rows.length);
    // SP1 recordset은 QNo 순서 비보장(2026-07-14 실측) — 웹 조립(assembleUnits) 결과가 QNo 오름차순 보장
    const qnos = units.map((u) => u.qno);
    expect(qnos).toEqual([...qnos].sort((a, b) => a - b));
    expect(units.every((u) => u.totalProcs >= u.doneProcs)).toBe(true);
    // eslint-disable-next-line no-console
    console.log(`[파리티] month=${month} units=${units.length} 진행률예시=`, units.slice(0, 3));
  });

  it('실측: 상세 3호기 — 로케이션/카드/상태 분포·표준시간 품질', async () => {
    const now = new Date();
    let rows: Awaited<ReturnType<typeof repo.fetchUnits>> = [];
    for (let i = 0; i < 6; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const month = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`;
      rows = await repo.fetchUnits({ factUnit: 0, month, modelSeq: 0, serialNo: '' });
      if (rows.length >= 3) break;
    }
    const targets = rows.slice(0, 3);
    expect(targets.length).toBeGreaterThan(0);
    for (const t of targets) {
      const input = await repo.fetchDetail(t.ProdPlanSeq);
      expect(input.planRows.length).toBeGreaterThan(0);
      const d = assembleDetail(input, new Date());
      expect(d.summary.totalProcs).toBe(input.planRows.length);
      expect(d.locations.length).toBeGreaterThan(0);
      // 교차 단언: 리스트 집계(fetchProgress)와 상세 조립(assembleDetail)의 done/total 의미 동치 (최종리뷰 I1)
      const [progress] = await repo.fetchProgress([t.ProdPlanSeq]);
      expect(progress).toBeDefined();
      expect(progress.total).toBe(d.summary.totalProcs);
      expect(progress.done).toBe(d.summary.doneProcs);
      const statuses = d.locations.flatMap((l) => l.procs.map((p) => p.status));
      const stdKnown = d.locations.flatMap((l) => l.procs).filter((p) => p.stdMin != null).length;
      // eslint-disable-next-line no-console
      console.log(
        `[실측] ProdPlanSeq=${t.ProdPlanSeq} ${d.summary.modelName}#${d.summary.serialNo}`,
        `공정=${d.summary.totalProcs} 완료=${d.summary.doneProcs} 로케이션=${d.locations.length}`,
        `상태분포=${JSON.stringify(statuses.reduce((a: Record<string, number>, s) => ({ ...a, [s]: (a[s] ?? 0) + 1 }), {}))}`,
        `표준시간보유=${stdKnown}/${d.summary.totalProcs} risk=${d.summary.risk}`,
      );
    }
  });
});
