// src/api/hed/dashboard/dashboard-at.equiv.int.spec.ts
// 등가 게이트: AT 로트 완성수량(병목 MIN) 쿼리 vs 운영 SP evdm_SPDNewPOPDailyMultiWorkerProdPlanQuery
// 실DB(.206/evdm READ-ONLY). AT 로케이션(BizUnit=5) 전수 × 최근 90일 착수 로트의 ActualQty 전건 비교.
// 대시보드 리포지토리(dashboard-at.repository.ts)는 완성수량에 SP 주석 변형 #1(수량보고 공정만 MIN)을 사용한다 —
// 본 스펙은 SP 활성 변형(미착수 계획공정=0)과의 파리티 증명으로 유지.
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
});
