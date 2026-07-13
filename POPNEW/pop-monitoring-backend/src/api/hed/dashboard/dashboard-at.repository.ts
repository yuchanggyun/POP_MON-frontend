// src/api/hed/dashboard/dashboard-at.repository.ts
import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import type { TrendRow } from './dashboard.mapper';

export interface AtKpiRaw {
  planQty: number;
  lotsTotal: number;
  doneQty: number;
  lotsDone: number;
  lotsActive: number;
  lotsWaiting: number;
  avgLotLead: number | null;
  errors: number;
  manDays: number | null;
}
export interface AtLeadtimeWorstRaw {
  modelSeq: number;
  modelName: string | null;
  lots: number;
  planDays: number | null;
  actDays: number | null;
}
export interface AtDelayedLotRaw {
  prodPlanSeq: number;
  prodPlanNo: string;
  modelName: string | null;
  planQty: number;
  doneQty: number;
  delayDays: number;
}

const COMPANY_SEQ = 1;
const AT_FACT_UNIT = 4; // 실측: AT = FactUnit 4 (BizUnit 5)

// AT 로트 = MPS 일일생산계획 중 POP 연계 로트만 (2026-07-14 재결정 — spec §10 정정 1)
// (MPS FactUnit=4 전체는 POP 미연계 로트 대량 포함: 2026년 2,854로트/44,146개 → 왜곡)
const CTE_LOT = `lot AS (
  SELECT sp.ProdPlanSeq, sp.ProdPlanNo, sp.ItemSeq, sp.ProdQty, sp.SrtDate, sp.EndDate
  FROM   _TPDMPSDailyProdPlan sp
  WHERE  sp.CompanySeq = @CompanySeq AND sp.FactUnit = @FactUnit
    AND  EXISTS (SELECT 1 FROM EVDM_TPDPOPDailyProdPlan p
                 WHERE p.CompanySeq = sp.CompanySeq AND p.ProdPlanSeq = sp.ProdPlanSeq)
)`;

// 로트 완성수량 = 수량보고(ActualQty>0) 공정별 합의 MIN(병목) — 2026-07-14 재결정(spec §10 정정 2).
// 운영 SP evdm_SPDNewPOPDailyMultiWorkerProdPlanQuery 주석 변형 #1과 동일 규칙.
// (활성 변형: 미착수 계획공정=0 은 실DB 완료 0/654건 → 대시보드 지표 부적합.
//  활성 변형과의 파리티 증명은 dashboard-at.equiv.int.spec.ts로 유지)
// 수량보고가 전무한 로트는 done 행 없음(NULL) → 미완료.
const CTE_DONE = `done AS (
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
  GROUP BY q.ProdPlanSeq
)`;

// 완성월 = ActualQty>0 마지막 보고일(YYYYMMDD). 완료 로트의 수량을 이 달에 귀속 (spec §4-4)
const CTE_DM = `dm AS (
  SELECT w.ProdPlanSeq, MAX(k.WorkingDate) AS lastDate
  FROM   EVDM_TPDPOPDailyWork w
  JOIN   EVDM_TPDPOPDailyWorker k ON k.CompanySeq = w.CompanySeq AND k.WorkSeq = w.WorkSeq
  WHERE  w.CompanySeq = @CompanySeq AND k.ActualQty > 0
    AND  RTRIM(k.WorkingDate) LIKE '[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]'
  GROUP BY w.ProdPlanSeq
)`;

// 로트 실적 리드타임 = 실적 최초시작 ~ 최종종료
const CTE_LT = `lt AS (
  SELECT w.ProdPlanSeq,
         MIN(CASE WHEN ISDATE(NULLIF(w.WorkingSTDate, '')) = 1 THEN CONVERT(date, w.WorkingSTDate, 112) END) AS stDate,
         MAX(CASE WHEN ISDATE(NULLIF(w.WorkingENDDate, '')) = 1 THEN CONVERT(date, w.WorkingENDDate, 112) END) AS enDate
  FROM   EVDM_TPDPOPDailyWork w
  WHERE  w.CompanySeq = @CompanySeq AND w.FactUnit = @FactUnit
  GROUP BY w.ProdPlanSeq
)`;

// 로트→기종: POP 계획의 ModelSeq (_TDAUMinor 해석)
const CTE_PM = `pm AS (
  SELECT ProdPlanSeq, MIN(ModelSeq) AS ModelSeq
  FROM   EVDM_TPDPOPDailyProdPlan
  WHERE  CompanySeq = @CompanySeq
  GROUP BY ProdPlanSeq
)`;

// 완료 로트 판정 = ProdQty > 0 AND doneQty >= ProdQty (운영 SP '전체완료' 계보)
const DONE_LOT = `l.ProdQty > 0 AND d.doneQty >= l.ProdQty`;

@Injectable()
export class HedAtDashboardRepository {
  constructor(private readonly mssql: MssqlService) {}

  private req(year: number): sql.Request {
    return this.mssql
      .request()
      .input('CompanySeq', sql.Int, COMPANY_SEQ)
      .input('FactUnit', sql.Int, AT_FACT_UNIT)
      .input('Year', sql.NVarChar(4), String(year));
  }

  /** KPI — 단일 배치(6 recordsets). EVDM compat 100: TRY_CONVERT/IIF 금지 */
  async fetchKpi(year: number): Promise<AtKpiRaw> {
    const result = await this.req(year).query(`
      ;WITH ${CTE_LOT}
      SELECT ISNULL(SUM(ProdQty), 0) AS planQty, COUNT(*) AS lotsTotal
      FROM lot WHERE LEFT(EndDate, 4) = @Year;

      ;WITH ${CTE_LOT}, ${CTE_DONE}, ${CTE_DM}
      SELECT ISNULL(SUM(d.doneQty), 0) AS v
      FROM lot l
      JOIN done d ON d.ProdPlanSeq = l.ProdPlanSeq AND ${DONE_LOT}
      JOIN dm    ON dm.ProdPlanSeq = l.ProdPlanSeq
      WHERE LEFT(dm.lastDate, 4) = @Year;

      ;WITH ${CTE_LOT}, ${CTE_DONE},
      hw AS (  -- 실적(DailyWork) 존재 로트 (집계식 안 EXISTS는 무효 T-SQL → CTE+LEFT JOIN)
        SELECT DISTINCT w.ProdPlanSeq
        FROM EVDM_TPDPOPDailyWork w
        WHERE w.CompanySeq = @CompanySeq
          AND EXISTS (SELECT 1 FROM lot l WHERE l.ProdPlanSeq = w.ProdPlanSeq)
      )
      SELECT SUM(CASE WHEN l.ProdQty > 0 AND ISNULL(d.doneQty, 0) >= l.ProdQty THEN 1 ELSE 0 END) AS lotsDone,
             SUM(CASE WHEN NOT (l.ProdQty > 0 AND ISNULL(d.doneQty, 0) >= l.ProdQty)
                       AND hw.ProdPlanSeq IS NOT NULL THEN 1 ELSE 0 END) AS lotsActive,
             SUM(CASE WHEN hw.ProdPlanSeq IS NULL THEN 1 ELSE 0 END) AS lotsWaiting
      FROM lot l
      LEFT JOIN done d ON d.ProdPlanSeq = l.ProdPlanSeq
      LEFT JOIN hw     ON hw.ProdPlanSeq = l.ProdPlanSeq
      WHERE LEFT(l.EndDate, 4) = @Year;

      ;WITH ${CTE_LOT}, ${CTE_DONE}, ${CTE_DM}, ${CTE_LT}
      SELECT AVG(CAST(DATEDIFF(DAY, t.stDate, t.enDate) AS float)) AS v
      FROM lot l
      JOIN done d ON d.ProdPlanSeq = l.ProdPlanSeq AND ${DONE_LOT}
      JOIN dm    ON dm.ProdPlanSeq = l.ProdPlanSeq AND LEFT(dm.lastDate, 4) = @Year
      JOIN lt t  ON t.ProdPlanSeq = l.ProdPlanSeq
      WHERE t.stDate IS NOT NULL AND t.enDate IS NOT NULL AND t.enDate >= t.stDate;

      SELECT COUNT(*) AS v
      FROM EVDM_TPDPOPProcErrorInfo e
      JOIN EVDM_TPDPOPDailyWork w ON w.CompanySeq = e.CompanySeq AND w.WorkSeq = e.WorkSeq
      WHERE e.CompanySeq = @CompanySeq AND w.FactUnit = @FactUnit AND LEFT(e.StopDate, 4) = @Year;

      SELECT SUM(CAST(LEFT(RTRIM(k.TotalWorkingHour), 2) AS int) * 60
               + CAST(SUBSTRING(RTRIM(k.TotalWorkingHour), 4, 2) AS int)) / 60.0 / 8.0 AS v
      FROM EVDM_TPDPOPDailyWorker k
      JOIN EVDM_TPDPOPDailyWork w ON w.CompanySeq = k.CompanySeq AND w.WorkSeq = k.WorkSeq
      WHERE k.CompanySeq = @CompanySeq AND w.FactUnit = @FactUnit AND LEFT(k.WorkingDate, 4) = @Year
        AND RTRIM(k.TotalWorkingHour) LIKE '[0-9][0-9]:[0-9][0-9]';
    `);
    const rs = result.recordsets as sql.IRecordSet<Record<string, unknown>>[];
    return {
      planQty: Number(rs[0][0]?.planQty ?? 0),
      lotsTotal: Number(rs[0][0]?.lotsTotal ?? 0),
      doneQty: Number(rs[1][0]?.v ?? 0),
      lotsDone: Number(rs[2][0]?.lotsDone ?? 0),
      lotsActive: Number(rs[2][0]?.lotsActive ?? 0),
      lotsWaiting: Number(rs[2][0]?.lotsWaiting ?? 0),
      avgLotLead: rs[3][0]?.v == null ? null : Number(rs[3][0].v),
      errors: Number(rs[4][0]?.v ?? 0),
      manDays: rs[5][0]?.v == null ? null : Number(rs[5][0].v),
    };
  }

  /** 월별 생산수량 추이 — 완료 로트의 완성수량을 완성월에 귀속 (당해+전년 raw rows) */
  async fetchTrend(year: number): Promise<TrendRow[]> {
    const result = await this.req(year)
      .input('PrevYear', sql.NVarChar(4), String(year - 1))
      .query(`
        ;WITH ${CTE_LOT}, ${CTE_DONE}, ${CTE_DM}
        SELECT LEFT(dm.lastDate, 4) AS yr, CAST(SUBSTRING(dm.lastDate, 5, 2) AS int) AS mon,
               SUM(d.doneQty) AS cnt
        FROM lot l
        JOIN done d ON d.ProdPlanSeq = l.ProdPlanSeq AND ${DONE_LOT}
        JOIN dm    ON dm.ProdPlanSeq = l.ProdPlanSeq
        WHERE LEFT(dm.lastDate, 4) IN (@Year, @PrevYear)
        GROUP BY LEFT(dm.lastDate, 4), SUBSTRING(dm.lastDate, 5, 2)
        ORDER BY yr, mon`);
    return (result.recordset ?? []) as TrendRow[];
  }

  /** 기종별 로트 리드타임 WORST — 완료 로트 한정, 실적 LT 긴 순 */
  async fetchLeadtimeWorst(year: number, top: number): Promise<AtLeadtimeWorstRaw[]> {
    const result = await this.req(year)
      .input('Top', sql.Int, top)
      .query(`
        ;WITH ${CTE_LOT}, ${CTE_DONE}, ${CTE_DM}, ${CTE_LT}, ${CTE_PM}
        SELECT TOP (@Top)
               pm.ModelSeq AS modelSeq,
               MAX(ISNULL(m.MinorName, '')) AS modelName,
               COUNT(*) AS lots,
               AVG(CASE WHEN ISDATE(NULLIF(l.SrtDate, '')) = 1 AND ISDATE(NULLIF(l.EndDate, '')) = 1
                        THEN CAST(DATEDIFF(DAY, CONVERT(date, l.SrtDate, 112), CONVERT(date, l.EndDate, 112)) AS float) END) AS planDays,
               AVG(CAST(DATEDIFF(DAY, t.stDate, t.enDate) AS float)) AS actDays
        FROM lot l
        JOIN done d ON d.ProdPlanSeq = l.ProdPlanSeq AND ${DONE_LOT}
        JOIN dm    ON dm.ProdPlanSeq = l.ProdPlanSeq AND LEFT(dm.lastDate, 4) = @Year
        JOIN lt t  ON t.ProdPlanSeq = l.ProdPlanSeq
               AND t.stDate IS NOT NULL AND t.enDate IS NOT NULL AND t.enDate >= t.stDate
        JOIN pm    ON pm.ProdPlanSeq = l.ProdPlanSeq
        -- 기종명: AT ModelSeq는 _TDAUMinor 해석 (EHB25 등 — 실측 검증)
        LEFT JOIN (SELECT MinorSeq, MAX(MinorName) AS MinorName FROM _TDAUMinor GROUP BY MinorSeq) m
               ON m.MinorSeq = pm.ModelSeq
        GROUP BY pm.ModelSeq
        ORDER BY actDays DESC`);
    return (result.recordset ?? []) as AtLeadtimeWorstRaw[];
  }

  /**
   * 지연 로트 WORST — 미완료 & 계획종료 경과. 60일 무활동 fossil 제외
   * (project_at_waiting_carryover_fossil 정책과 일관: 마지막 활동일·계획종료일 모두 cut 이전이면 제외)
   */
  async fetchDelayedLots(todayYmd: string, cutYmd: string, top: number): Promise<AtDelayedLotRaw[]> {
    const result = await this.mssql
      .request()
      .input('CompanySeq', sql.Int, COMPANY_SEQ)
      .input('FactUnit', sql.Int, AT_FACT_UNIT)
      .input('Today', sql.NVarChar(8), todayYmd)
      .input('Cut', sql.NVarChar(8), cutYmd)
      .input('Top', sql.Int, top)
      .query(`
        ;WITH ${CTE_LOT}, ${CTE_DONE}, ${CTE_PM},
        act AS (
          SELECT ProdPlanSeq,
                 MAX(CASE WHEN ISNULL(WorkingENDDate, '') > ISNULL(WorkingSTDate, '')
                          THEN WorkingENDDate ELSE WorkingSTDate END) AS lastAct
          FROM   EVDM_TPDPOPDailyWork
          WHERE  CompanySeq = @CompanySeq AND FactUnit = @FactUnit
          GROUP BY ProdPlanSeq
        )
        SELECT TOP (@Top)
               l.ProdPlanSeq AS prodPlanSeq,
               RTRIM(l.ProdPlanNo) AS prodPlanNo,
               ISNULL(m.MinorName, '') AS modelName,
               l.ProdQty AS planQty,
               ISNULL(d.doneQty, 0) AS doneQty,
               DATEDIFF(DAY, CONVERT(date, l.EndDate, 112), CONVERT(date, @Today, 112)) AS delayDays
        FROM lot l
        LEFT JOIN done d ON d.ProdPlanSeq = l.ProdPlanSeq
        LEFT JOIN act a  ON a.ProdPlanSeq = l.ProdPlanSeq
        LEFT JOIN pm     ON pm.ProdPlanSeq = l.ProdPlanSeq
        LEFT JOIN (SELECT MinorSeq, MAX(MinorName) AS MinorName FROM _TDAUMinor GROUP BY MinorSeq) m
               ON m.MinorSeq = pm.ModelSeq
        WHERE ISDATE(NULLIF(l.EndDate, '')) = 1
          AND l.EndDate < @Today
          AND NOT (l.ProdQty > 0 AND ISNULL(d.doneQty, 0) >= l.ProdQty)
          AND (ISNULL(a.lastAct, '') >= @Cut OR l.EndDate >= @Cut)
        ORDER BY delayDays DESC`);
    return (result.recordset ?? []) as AtDelayedLotRaw[];
  }
}
