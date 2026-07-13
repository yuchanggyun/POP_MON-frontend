import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import type { TrendRow } from './dashboard.mapper';

export interface KpiRaw {
  target: number;
  shipped: number;
  avgLead: number | null;
  done: number;
  total: number;
  errors: number;
  manDays: number | null;
}
export interface LeadtimeWorstRaw {
  modelSeq: number;
  modelName: string | null;
  units: number;
  stdLeadDays: number | null;
  actLeadDays: number | null;
}
export interface ProcErrorTypeRaw {
  stopType: number;
  typeName: string | null;
  cnt: number;
  lossHours: number | null;
  ratio: number | null;
}

const COMPANY_SEQ = 1;

// 유닛(ProdPlanSeq) → 사업부(FactUnit) 귀속. 실측: 유닛별 FactUnit 단일값 100% → MIN=정확
const CTE_FU = `fu AS (
  SELECT ProdPlanSeq, MIN(FactUnit) AS fu
  FROM   EVDM_TPDPOPDailyWork
  WHERE  CompanySeq = @CompanySeq
  GROUP BY ProdPlanSeq
)`;
// 유닛 완성일 = MAX(CompleteDate). MIN이면 부분공정 조기완성이 잡혀 리드타임 음수化(실측)
const CTE_COMP = `comp AS (
  SELECT ProdPlanSeq, MAX(CompleteDate) AS cd
  FROM   EVDM_TPDPOPProcTypeChkInfo
  WHERE  CompanySeq = @CompanySeq AND CompleteYN = '1' AND ISDATE(NULLIF(CompleteDate, '')) = 1
  GROUP BY ProdPlanSeq
)`;
const CTE_ST = `st AS (
  SELECT ProdPlanSeq,
         MIN(CASE WHEN ISDATE(NULLIF(WorkingSTDate, '')) = 1 THEN CONVERT(date, WorkingSTDate, 112) END) AS stDate
  FROM   EVDM_TPDPOPDailyWork
  WHERE  CompanySeq = @CompanySeq
  GROUP BY ProdPlanSeq
)`;

@Injectable()
export class HedDashboardRepository {
  constructor(private readonly mssql: MssqlService) {}

  private req(factUnit: number, year: number): sql.Request {
    return this.mssql
      .request()
      .input('CompanySeq', sql.Int, COMPANY_SEQ)
      .input('FactUnit', sql.Int, factUnit)
      .input('Year', sql.NVarChar(4), String(year));
  }

  /** KPI 6종 — 단일 배치(6 recordsets). EVDM compat 100: TRY_CONVERT/IIF 금지 */
  async fetchKpi(factUnit: number, year: number): Promise<KpiRaw> {
    const result = await this.req(factUnit, year).query(`
      ;WITH ${CTE_FU},
      pl AS (SELECT ProdPlanSeq, MAX(EndDate) AS ed FROM EVDM_TPDPOPDailyProdPlan WHERE CompanySeq = @CompanySeq GROUP BY ProdPlanSeq)
      SELECT COUNT(*) AS v FROM pl p JOIN fu f ON f.ProdPlanSeq = p.ProdPlanSeq
      WHERE f.fu = @FactUnit AND LEFT(p.ed, 4) = @Year;

      ;WITH ${CTE_FU}, ${CTE_COMP}
      SELECT COUNT(*) AS v FROM comp c JOIN fu f ON f.ProdPlanSeq = c.ProdPlanSeq
      WHERE f.fu = @FactUnit AND LEFT(c.cd, 4) = @Year;

      ;WITH ${CTE_FU}, ${CTE_COMP}, ${CTE_ST}
      SELECT AVG(CAST(DATEDIFF(DAY, s.stDate, CONVERT(date, c.cd, 112)) AS float)) AS v
      FROM comp c
      JOIN fu f ON f.ProdPlanSeq = c.ProdPlanSeq
      JOIN st s ON s.ProdPlanSeq = c.ProdPlanSeq
      WHERE f.fu = @FactUnit AND LEFT(c.cd, 4) = @Year AND s.stDate IS NOT NULL
        AND DATEDIFF(DAY, s.stDate, CONVERT(date, c.cd, 112)) >= 0;

      SELECT SUM(CASE WHEN EndYN = '1' OR WorkStatus = 2000278004 THEN 1 ELSE 0 END) AS done, COUNT(*) AS total
      FROM EVDM_TPDPOPDailyWork
      WHERE CompanySeq = @CompanySeq AND FactUnit = @FactUnit AND LEFT(WorkingSTDate, 4) = @Year;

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
      target: Number(rs[0][0]?.v ?? 0),
      shipped: Number(rs[1][0]?.v ?? 0),
      avgLead: rs[2][0]?.v == null ? null : Number(rs[2][0].v),
      done: Number(rs[3][0]?.done ?? 0),
      total: Number(rs[3][0]?.total ?? 0),
      errors: Number(rs[4][0]?.v ?? 0),
      manDays: rs[5][0]?.v == null ? null : Number(rs[5][0].v),
    };
  }

  /** 월별 완성 추이 (당해+전년 raw rows) */
  async fetchTrend(factUnit: number, year: number): Promise<TrendRow[]> {
    const result = await this.req(factUnit, year)
      .input('PrevYear', sql.NVarChar(4), String(year - 1))
      .query(`
        ;WITH ${CTE_FU}, ${CTE_COMP}
        SELECT LEFT(c.cd, 4) AS yr, CAST(SUBSTRING(c.cd, 5, 2) AS int) AS mon, COUNT(*) AS cnt
        FROM comp c JOIN fu f ON f.ProdPlanSeq = c.ProdPlanSeq
        WHERE f.fu = @FactUnit AND LEFT(c.cd, 4) IN (@Year, @PrevYear)
        GROUP BY LEFT(c.cd, 4), SUBSTRING(c.cd, 5, 2)
        ORDER BY yr, mon`);
    return (result.recordset ?? []) as TrendRow[];
  }

  /** 기종별 리드타임 WORST — 완성 호기 한정, 실제 LT 긴 순 */
  async fetchLeadtimeWorst(factUnit: number, year: number, top: number): Promise<LeadtimeWorstRaw[]> {
    const result = await this.req(factUnit, year)
      .input('Top', sql.Int, top)
      .query(`
        ;WITH ${CTE_FU}, ${CTE_COMP}, ${CTE_ST},
        pl AS (
          SELECT ProdPlanSeq, MIN(ModelSeq) AS ModelSeq,
                 MIN(CASE WHEN ISDATE(NULLIF(SrtDate, '')) = 1 THEN CONVERT(date, SrtDate, 112) END) AS pStart,
                 MAX(CASE WHEN ISDATE(NULLIF(EndDate, '')) = 1 THEN CONVERT(date, EndDate, 112) END) AS pEnd
          FROM EVDM_TPDPOPDailyProdPlan WHERE CompanySeq = @CompanySeq GROUP BY ProdPlanSeq
        )
        SELECT TOP (@Top)
               p.ModelSeq AS modelSeq,
               MAX(ISNULL(m.MinorName, '')) AS modelName,
               COUNT(*) AS units,
               AVG(CAST(DATEDIFF(DAY, p.pStart, p.pEnd) AS float)) AS stdLeadDays,
               AVG(CAST(DATEDIFF(DAY, s.stDate, CONVERT(date, c.cd, 112)) AS float)) AS actLeadDays
        FROM comp c
        JOIN fu f ON f.ProdPlanSeq = c.ProdPlanSeq AND f.fu = @FactUnit
        JOIN st s ON s.ProdPlanSeq = c.ProdPlanSeq
        JOIN pl p ON p.ProdPlanSeq = c.ProdPlanSeq
        -- 기종명: POP ModelSeq는 _TDAModel이 아닌 _TDAUMinor 해석 (원본 SP evdm_TPDPOPDailyWorkProcTypeWorkEndQuery 준거)
        LEFT JOIN (SELECT MinorSeq, MAX(MinorName) AS MinorName FROM _TDAUMinor GROUP BY MinorSeq) m
               ON m.MinorSeq = p.ModelSeq
        WHERE LEFT(c.cd, 4) = @Year AND s.stDate IS NOT NULL AND p.pStart IS NOT NULL
          AND DATEDIFF(DAY, s.stDate, CONVERT(date, c.cd, 112)) >= 0
        GROUP BY p.ModelSeq
        ORDER BY actLeadDays DESC`);
    return (result.recordset ?? []) as LeadtimeWorstRaw[];
  }

  /** 이상 유형 WORST — 손실시간: 미종결은 GETDATE() 보정, 유형명 _TDAUMinor dedupe 조인 */
  async fetchProcErrorTypes(factUnit: number, year: number, top: number): Promise<ProcErrorTypeRaw[]> {
    const result = await this.req(factUnit, year)
      .input('Top', sql.Int, top)
      .query(`
        ;WITH e AS (
          SELECT e.StopType,
                 CASE WHEN ISDATE(NULLIF(e.StopDate, '')) = 1 AND RTRIM(e.StopTime) LIKE '[0-9][0-9]:[0-9][0-9]'
                      THEN DATEDIFF(MINUTE,
                             CONVERT(datetime, RTRIM(e.StopDate) + ' ' + RTRIM(e.StopTime)),
                             CASE WHEN ISDATE(NULLIF(e.ClosedDate, '')) = 1 AND RTRIM(e.ClosedTime) LIKE '[0-9][0-9]:[0-9][0-9]'
                                  THEN CONVERT(datetime, RTRIM(e.ClosedDate) + ' ' + RTRIM(e.ClosedTime))
                                  ELSE GETDATE() END)
                 END AS lossMin
          FROM EVDM_TPDPOPProcErrorInfo e
          JOIN EVDM_TPDPOPDailyWork w ON w.CompanySeq = e.CompanySeq AND w.WorkSeq = e.WorkSeq
          WHERE e.CompanySeq = @CompanySeq AND w.FactUnit = @FactUnit AND LEFT(e.StopDate, 4) = @Year
        )
        SELECT TOP (@Top)
               e.StopType AS stopType,
               MAX(nm.MinorName) AS typeName,
               COUNT(*) AS cnt,
               SUM(CASE WHEN e.lossMin > 0 THEN e.lossMin ELSE 0 END) / 60.0 AS lossHours,
               COUNT(*) * 100.0 / NULLIF(SUM(COUNT(*)) OVER (), 0) AS ratio
        FROM e
        LEFT JOIN (SELECT MinorSeq, MAX(MinorName) AS MinorName FROM _TDAUMinor GROUP BY MinorSeq) nm
               ON nm.MinorSeq = e.StopType
        GROUP BY e.StopType
        ORDER BY cnt DESC`);
    return (result.recordset ?? []) as ProcErrorTypeRaw[];
  }
}
