import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';

export interface SummaryRaw {
  totalWorkers: number;
  activeWorkers: number;
  totalMinutes: number;
  workMinutes: number;
}
export interface WorkerRowRaw {
  workingDate: string;
  empSeq: number;
  empName: string;
  serialNo: string;
  procTypeName: string;
  procName: string;
  hourFr: string;
  hourTo: string;
  totalHour: string;
  workStatus: number;
  workStatusName: string;
}
export interface ProcTypeHoursRaw {
  procTypeName: string;
  workMinutes: number;
}

const COMPANY_SEQ = 1;
export const ROW_LIMIT = 5000;
const IDLE_STATUS = 2000278005; // 비가동

// 'H{1,3}:MM' → 분. compat-100 안전. 고정 LEFT(2) 금지('26:00' 등 실존) — CHARINDEX 분리
const MIN_EXPR = `
  CASE WHEN CHARINDEX(':', RTRIM(k.TotalWorkingHour)) > 1
        AND LEFT(RTRIM(k.TotalWorkingHour), CHARINDEX(':', RTRIM(k.TotalWorkingHour)) - 1) NOT LIKE '%[^0-9]%'
        AND LEN(RTRIM(k.TotalWorkingHour)) - CHARINDEX(':', RTRIM(k.TotalWorkingHour)) = 2
        AND SUBSTRING(RTRIM(k.TotalWorkingHour), CHARINDEX(':', RTRIM(k.TotalWorkingHour)) + 1, 2) NOT LIKE '%[^0-9]%'
   THEN CAST(LEFT(RTRIM(k.TotalWorkingHour), CHARINDEX(':', RTRIM(k.TotalWorkingHour)) - 1) AS int) * 60
      + CAST(SUBSTRING(RTRIM(k.TotalWorkingHour), CHARINDEX(':', RTRIM(k.TotalWorkingHour)) + 1, 2) AS int)
   ELSE 0 END`;

// 기준 조인: 인원투입 원장(k) × 작업(w=FactUnit 보유). 기간 필터 = k.WorkingDate
const BASE_JOIN = `
      FROM EVDM_TPDPOPDailyWorker k
      JOIN EVDM_TPDPOPDailyWork w
        ON w.CompanySeq = k.CompanySeq AND w.WorkSeq = k.WorkSeq`;
const BASE_WHERE = `
      WHERE k.CompanySeq = @CompanySeq AND w.FactUnit = @FactUnit
        AND k.WorkingDate BETWEEN @FromDate AND @ToDate`;

@Injectable()
export class HedWorkerStatusRepository {
  constructor(private readonly mssql: MssqlService) {}

  /** 요약 + 인원별 행(TOP 5001) + 수순공정별 공수 — 단일 배치 3 recordsets. READ-ONLY */
  async fetchWorkerStatus(
    factUnit: number,
    from: string,
    to: string,
  ): Promise<{ summary: SummaryRaw; rows: WorkerRowRaw[]; byProcType: ProcTypeHoursRaw[] }> {
    const result = await this.mssql
      .request()
      .input('CompanySeq', sql.Int, COMPANY_SEQ)
      .input('FactUnit', sql.Int, factUnit)
      .input('FromDate', sql.NVarChar(8), from)
      .input('ToDate', sql.NVarChar(8), to)
      .input('IdleStatus', sql.Int, IDLE_STATUS)
      .input('RowLimitPlus', sql.Int, ROW_LIMIT + 1)
      .query(`
      SELECT COUNT(DISTINCT k.EmpSeq) AS totalWorkers,
             COUNT(DISTINCT CASE WHEN k.WorkStatus <> @IdleStatus THEN k.EmpSeq END) AS activeWorkers,
             ISNULL(SUM(${MIN_EXPR}), 0) AS totalMinutes,
             ISNULL(SUM(CASE WHEN k.WorkStatus <> @IdleStatus THEN ${MIN_EXPR} ELSE 0 END), 0) AS workMinutes
      ${BASE_JOIN}
      ${BASE_WHERE};

      SELECT TOP (@RowLimitPlus)
             k.WorkingDate AS workingDate,
             k.EmpSeq AS empSeq,
             ISNULL(e.EmpName, '') AS empName,
             ISNULL(pop.SerialNo, '') AS serialNo,
             ISNULL(t.ProcTypeName, '') AS procTypeName,
             ISNULL(b.ProcName, '') AS procName,
             RTRIM(ISNULL(k.WorkingHourFr, '')) AS hourFr,
             RTRIM(ISNULL(k.WorkingHourTo, '')) AS hourTo,
             RTRIM(ISNULL(k.TotalWorkingHour, '')) AS totalHour,
             k.WorkStatus AS workStatus,
             ISNULL(st.MinorName, '') AS workStatusName
      ${BASE_JOIN}
      LEFT JOIN _TDAEMP e ON e.CompanySeq = k.CompanySeq AND e.EmpSeq = k.EmpSeq
      LEFT JOIN EVDM_TPDPOPProcType t ON t.CompanySeq = w.CompanySeq AND t.ProcTypeSeq = w.ProcTypeSeq
      LEFT JOIN EVDM_TPDPOPBaseProcess b ON b.CompanySeq = w.CompanySeq AND b.ProcSeq = w.ProcSeq
      OUTER APPLY (
        SELECT TOP 1 PP.SerialNo
        FROM EVDM_TPDPOPDailyProdPlan PP
        WHERE PP.CompanySeq = w.CompanySeq AND PP.ProdPlanSeq = w.ProdPlanSeq
          AND PP.PoPProcSeq = w.PoPProcSeq
        ORDER BY PP.PoPProcSerl
      ) pop
      LEFT JOIN (SELECT MinorSeq, MIN(MinorName) AS MinorName FROM _TDAUMinor GROUP BY MinorSeq) st
        ON st.MinorSeq = k.WorkStatus
      ${BASE_WHERE}
      ORDER BY k.WorkingDate DESC, ISNULL(e.EmpName, '') ASC, RTRIM(ISNULL(k.WorkingHourFr, '')) ASC;

      SELECT ISNULL(t.ProcTypeName, '(미지정)') AS procTypeName,
             ISNULL(SUM(CASE WHEN k.WorkStatus <> @IdleStatus THEN ${MIN_EXPR} ELSE 0 END), 0) AS workMinutes
      ${BASE_JOIN}
      LEFT JOIN EVDM_TPDPOPProcType t ON t.CompanySeq = w.CompanySeq AND t.ProcTypeSeq = w.ProcTypeSeq
      ${BASE_WHERE}
      GROUP BY ISNULL(t.ProcTypeName, '(미지정)')
      ORDER BY 2 DESC;
      `);

    const rs = result.recordsets as sql.IRecordSet<Record<string, unknown>>[];
    const s = rs[0][0] ?? {};
    return {
      summary: {
        totalWorkers: Number(s.totalWorkers ?? 0),
        activeWorkers: Number(s.activeWorkers ?? 0),
        totalMinutes: Number(s.totalMinutes ?? 0),
        workMinutes: Number(s.workMinutes ?? 0),
      },
      rows: rs[1] as unknown as WorkerRowRaw[],
      byProcType: rs[2] as unknown as ProcTypeHoursRaw[],
    };
  }
}
