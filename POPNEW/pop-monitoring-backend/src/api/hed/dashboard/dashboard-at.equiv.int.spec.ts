// src/api/hed/dashboard/dashboard-at.equiv.int.spec.ts
// 등가 게이트: AT 로트 완성수량(병목 MIN) 쿼리 vs 운영 SP evdm_SPDNewPOPDailyMultiWorkerProdPlanQuery
// 실DB(.206/evdm READ-ONLY). AT 로케이션(BizUnit=5) 전수 × 최근 90일 착수 로트의 ActualQty 전건 비교.
// 대시보드 리포지토리(dashboard-at.repository.ts)는 완성수량에 SP 주석 변형 #1(수량보고 공정만 MIN)을 사용한다 —
// 본 스펙은 SP 활성 변형(미착수 계획공정=0)과의 파리티 증명으로 유지.
// + 완화 변형 오라클(아래 두 번째 it): 배포 CTE_DONE(수량보고 공정만 MIN)을 strict 대비 단조성·완전보고 동치로 고정.
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';

jest.setTimeout(180000);

const stubLogger = (): PinoLogger =>
  ({ setContext: jest.fn(), debug: jest.fn(), error: jest.fn(), info: jest.fn(), warn: jest.fn() }) as unknown as PinoLogger;

// at-monitoring.proc.repository.ts의 표준 8파라미터 XML 빌더와 동일
const buildXml = (fields: Record<string, number | string>): string =>
  `<ROOT><DataBlock1>` +
  `<WorkingTag>A</WorkingTag><IDX_NO>1</IDX_NO><Status>0</Status><DataSeq>1</DataSeq>` +
  `<Selected>1</Selected><TABLE_NAME>DataBlock1</TABLE_NAME><IsChangedMst>0</IsChangedMst>` +
  Object.entries(fields)
    .map(([key, value]) => `<${key}>${value}</${key}>`)
    .join('') +
  `</DataBlock1></ROOT>`;

const ymd = (d: Date): string =>
  `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;

// Task 2의 CTE_DONE과 동일한 로직 (로트별 병목 완성수량) — 독립 실행형
const OUR_DONE_SQL = `
  ;WITH lot AS (
    SELECT ProdPlanSeq FROM _TPDMPSDailyProdPlan
    WHERE CompanySeq = @CompanySeq AND FactUnit = @FactUnit
  )
  SELECT q.ProdPlanSeq, MIN(q.qty) AS doneQty
  FROM (
    SELECT w.ProdPlanSeq, w.ProcSeq, SUM(ISNULL(k.ActualQty, 0)) AS qty
    FROM   EVDM_TPDPOPDailyWork w
    JOIN   EVDM_TPDPOPDailyWorker k ON k.CompanySeq = w.CompanySeq AND k.WorkSeq = w.WorkSeq
    WHERE  w.CompanySeq = @CompanySeq
      AND  EXISTS (SELECT 1 FROM lot l WHERE l.ProdPlanSeq = w.ProdPlanSeq)
    GROUP BY w.ProdPlanSeq, w.ProcSeq
    UNION ALL
    SELECT pp.ProdPlanSeq, pp.ProcSeq, 0
    FROM (
      SELECT DISTINCT p.ProdPlanSeq, p.ProcSeq
      FROM   EVDM_TPDPOPDailyProdPlan p
      WHERE  p.CompanySeq = @CompanySeq
        AND  EXISTS (SELECT 1 FROM lot l WHERE l.ProdPlanSeq = p.ProdPlanSeq)
    ) pp
    WHERE NOT EXISTS (
      SELECT 1 FROM EVDM_TPDPOPDailyWork w
      WHERE w.CompanySeq = @CompanySeq AND w.ProdPlanSeq = pp.ProdPlanSeq AND w.ProcSeq = pp.ProcSeq
    )
  ) q
  GROUP BY q.ProdPlanSeq`;

describe('AT 로트 완성수량 등가 게이트 (int)', () => {
  let app: INestApplication | null = null;
  let mssql: MssqlService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' })],
      providers: [MssqlService, { provide: PinoLogger, useValue: stubLogger() }],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    mssql = moduleRef.get(MssqlService);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('로케이션 전수 × 최근 90일: SP ActualQty와 병목 MIN 불일치 0', async () => {
    const pool = mssql.getPool();

    const ours = await pool
      .request()
      .input('CompanySeq', sql.Int, 1)
      .input('FactUnit', sql.Int, 4)
      .query(OUR_DONE_SQL);
    const ourMap = new Map<number, number>(
      (ours.recordset as Array<{ ProdPlanSeq: number; doneQty: number }>).map(
        (r) => [Number(r.ProdPlanSeq), Number(r.doneQty)],
      ),
    );

    const locs = await pool
      .request()
      .query(
        `SELECT ProcLocSeq FROM EVDM_TPDPOPLocation WHERE CompanySeq = 1 AND BizUnit = 5 ORDER BY ProcLocSeq`,
      );
    expect(locs.recordset.length).toBeGreaterThan(0);

    const end = ymd(new Date());
    const start = ymd(new Date(Date.now() - 90 * 24 * 3600 * 1000));

    let compared = 0;
    const mismatches: Array<Record<string, unknown>> = [];
    for (const { ProcLocSeq } of locs.recordset as Array<{ ProcLocSeq: number }>) {
      const req = pool.request();
      req.input(
        'xmlDocument',
        sql.NVarChar(sql.MAX),
        buildXml({
          FactUnit: 4, ProcLocSeq, ModelSeq: 0, ItemSeq: 0,
          ProdPlanNo: '', StartDate: start, EndDate: end,
        }),
      );
      req.input('xmlFlags', sql.Int, 2);
      req.input('ServiceSeq', sql.Int, 0);
      req.input('WorkingTag', sql.NVarChar(50), '');
      req.input('CompanySeq', sql.Int, 1);
      req.input('LanguageSeq', sql.Int, 1);
      req.input('UserSeq', sql.Int, 0);
      req.input('PgmSeq', sql.Int, 0);
      const result = await req.execute('evdm_SPDNewPOPDailyMultiWorkerProdPlanQuery');
      const rows = (result.recordsets?.[0] ?? result.recordset ?? []) as Array<{
        ProdPlanSeq: number; ActualQty: number;
      }>;
      for (const row of rows) {
        const mine = ourMap.get(Number(row.ProdPlanSeq));
        compared++;
        if (mine === undefined) {
          mismatches.push({ plan: row.ProdPlanSeq, sp: Number(row.ActualQty), ours: 'MISSING' });
        } else if (mine !== Number(row.ActualQty)) {
          mismatches.push({ plan: row.ProdPlanSeq, sp: Number(row.ActualQty), ours: mine });
        }
      }
    }

    // eslint-disable-next-line no-console
    console.log(`[equiv] compared=${compared} mismatches=${mismatches.length}`);
    expect(compared).toBeGreaterThan(20); // 표본 확보 확인
    expect(mismatches).toEqual([]); // 게이트: 불일치 0
  });

  // 배포 변형(완화: 수량보고 공정만 MIN — dashboard-at.repository.ts CTE_DONE과 동일 로직) 오라클:
  //  (1) 전 로트에서 relaxed ≥ strict (공정 집합이 부분집합이므로 MIN 단조성)
  //  (2) '모든 실적공정에 수량보고가 있고 미착수 계획공정이 없는' 로트에서는 relaxed === strict
  it('완화 변형 오라클: relaxed ≥ strict 전건 + 완전보고 로트에서 relaxed === strict', async () => {
    const pool = mssql.getPool();

    const RELAXED_SQL = `
      ;WITH lot AS (
        SELECT sp.ProdPlanSeq FROM _TPDMPSDailyProdPlan sp
        WHERE sp.CompanySeq = @CompanySeq AND sp.FactUnit = @FactUnit
      )
      SELECT q.ProdPlanSeq, MIN(q.qty) AS doneQty
      FROM (
        SELECT w.ProdPlanSeq, w.ProcSeq, SUM(k.ActualQty) AS qty
        FROM   EVDM_TPDPOPDailyWork w
        JOIN   EVDM_TPDPOPDailyWorker k ON k.CompanySeq = w.CompanySeq AND k.WorkSeq = w.WorkSeq
        WHERE  w.CompanySeq = @CompanySeq
          AND  k.ActualQty > 0
          AND  EXISTS (SELECT 1 FROM lot l WHERE l.ProdPlanSeq = w.ProdPlanSeq)
        GROUP BY w.ProdPlanSeq, w.ProcSeq
      ) q
      GROUP BY q.ProdPlanSeq`;

    // 완전보고 로트: 모든 POP 계획공정에 DailyWork가 있고, 실적공정 전부에 ActualQty>0 보고가 있는 로트
    const FULLY_REPORTED_SQL = `
      ;WITH lot AS (
        SELECT sp.ProdPlanSeq FROM _TPDMPSDailyProdPlan sp
        WHERE sp.CompanySeq = @CompanySeq AND sp.FactUnit = @FactUnit
      )
      SELECT l.ProdPlanSeq
      FROM lot l
      WHERE NOT EXISTS (          -- 미착수 계획공정 없음
        SELECT 1 FROM (SELECT DISTINCT p.ProdPlanSeq, p.ProcSeq
                       FROM EVDM_TPDPOPDailyProdPlan p WHERE p.CompanySeq = @CompanySeq) pp
        WHERE pp.ProdPlanSeq = l.ProdPlanSeq
          AND NOT EXISTS (SELECT 1 FROM EVDM_TPDPOPDailyWork w
                          WHERE w.CompanySeq = @CompanySeq AND w.ProdPlanSeq = pp.ProdPlanSeq AND w.ProcSeq = pp.ProcSeq)
      )
      AND NOT EXISTS (            -- 수량보고 없는 실적공정 없음 (Worker행 유무 무관, 공정 단위)
        SELECT 1 FROM (SELECT DISTINCT w.ProdPlanSeq, w.ProcSeq
                       FROM EVDM_TPDPOPDailyWork w WHERE w.CompanySeq = @CompanySeq) wp
        WHERE wp.ProdPlanSeq = l.ProdPlanSeq
          AND NOT EXISTS (
            SELECT 1 FROM EVDM_TPDPOPDailyWork w2
            JOIN EVDM_TPDPOPDailyWorker k2 ON k2.CompanySeq = w2.CompanySeq AND k2.WorkSeq = w2.WorkSeq
            WHERE w2.CompanySeq = @CompanySeq AND w2.ProdPlanSeq = wp.ProdPlanSeq
              AND w2.ProcSeq = wp.ProcSeq AND k2.ActualQty > 0)
      )`;

    const bind = (q: string) =>
      pool.request().input('CompanySeq', sql.Int, 1).input('FactUnit', sql.Int, 4).query(q);

    const [strict, relaxed, fully] = await Promise.all([
      bind(OUR_DONE_SQL),
      bind(RELAXED_SQL),
      bind(FULLY_REPORTED_SQL),
    ]);
    const strictMap = new Map<number, number>(
      (strict.recordset as Array<{ ProdPlanSeq: number; doneQty: number }>).map((r) => [
        Number(r.ProdPlanSeq), Number(r.doneQty),
      ]),
    );
    const relaxedMap = new Map<number, number>(
      (relaxed.recordset as Array<{ ProdPlanSeq: number; doneQty: number }>).map((r) => [
        Number(r.ProdPlanSeq), Number(r.doneQty),
      ]),
    );

    // (1) 단조성: relaxed ≥ strict (strict에만 있는 로트는 relaxed 부재=수량보고 전무 → 비교 제외)
    const violations: Array<Record<string, number>> = [];
    for (const [plan, rq] of relaxedMap) {
      const sq = strictMap.get(plan);
      if (sq !== undefined && rq < sq) violations.push({ plan, relaxed: rq, strict: sq });
    }
    expect(relaxedMap.size).toBeGreaterThan(100);
    expect(violations).toEqual([]);

    // (2) 완전보고 로트에서 동치
    const eqViolations: Array<Record<string, number | string>> = [];
    let eqCompared = 0;
    for (const { ProdPlanSeq } of fully.recordset as Array<{ ProdPlanSeq: number }>) {
      const plan = Number(ProdPlanSeq);
      const rq = relaxedMap.get(plan);
      const sq = strictMap.get(plan);
      if (rq === undefined || sq === undefined) continue;
      eqCompared++;
      if (rq !== sq) eqViolations.push({ plan, relaxed: rq, strict: sq });
    }
    // eslint-disable-next-line no-console
    console.log(`[relaxed-oracle] lots=${relaxedMap.size} eqCompared=${eqCompared} violations=0`);
    expect(eqViolations).toEqual([]);
  });
});
