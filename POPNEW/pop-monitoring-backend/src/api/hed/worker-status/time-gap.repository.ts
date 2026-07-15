import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { POP_PRODUCTION_DEPTS } from '../../at/pop-work-entry/pop-work-entry.sp.util';

export interface RosterRaw {
  empSeq: number;
  empName: string;
  deptSeq: number;
  deptName: string;
}
export interface ActualRaw {
  empSeq: number;
  minutes: number;
}
export interface ActiveRaw {
  empSeq: number;
}

const COMPANY_SEQ = 1;
const ACTIVE_WINDOW_DAYS = 30;

// 'H{1,3}:MM' → 분. compat-100 안전. 고정 LEFT(2) 금지('26:00' 실존) — CHARINDEX 분리
const MIN_EXPR = `
  CASE WHEN CHARINDEX(':', RTRIM(k.TotalWorkingHour)) > 1
        AND LEFT(RTRIM(k.TotalWorkingHour), CHARINDEX(':', RTRIM(k.TotalWorkingHour)) - 1) NOT LIKE '%[^0-9]%'
        AND LEN(RTRIM(k.TotalWorkingHour)) - CHARINDEX(':', RTRIM(k.TotalWorkingHour)) = 2
        AND SUBSTRING(RTRIM(k.TotalWorkingHour), CHARINDEX(':', RTRIM(k.TotalWorkingHour)) + 1, 2) NOT LIKE '%[^0-9]%'
   THEN CAST(LEFT(RTRIM(k.TotalWorkingHour), CHARINDEX(':', RTRIM(k.TotalWorkingHour)) - 1) AS int) * 60
      + CAST(SUBSTRING(RTRIM(k.TotalWorkingHour), CHARINDEX(':', RTRIM(k.TotalWorkingHour)) + 1, 2) AS int)
   ELSE 0 END`;

@Injectable()
export class HedTimeGapRepository {
  constructor(private readonly mssql: MssqlService) {}

  /**
   * 로스터 + 당일실적 + 활성자(직전 30일) — 단일 배치 3 recordsets. READ-ONLY.
   * ⚠ _TDAEmp/_TDADept는 (CompanySeq, 키) 복합키 — CompanySeq 반드시 포함(단독 조인 시 거래처 fan-out).
   */
  async fetchTimeGap(
    factUnit: number,
    date: string,
  ): Promise<{ roster: RosterRaw[]; actual: ActualRaw[]; active: ActiveRaw[] }> {
    const depts = POP_PRODUCTION_DEPTS[factUnit] ?? [];
    if (depts.length === 0) return { roster: [], actual: [], active: [] };
    // 서버측 숫자 상수만 — SQL 인라인 안전 (pop-work-entry 선례)
    const deptList = depts.join(', ');

    const result = await this.mssql
      .request()
      .input('CompanySeq', sql.Int, COMPANY_SEQ)
      .input('FactUnit', sql.Int, factUnit)
      .input('Date', sql.NVarChar(8), date)
      .input('ActiveDays', sql.Int, ACTIVE_WINDOW_DAYS - 1)
      .query(`
      -- 1) 로스터: 재직자 + 파견 (조회일 기준)
      --    ⚠ 사원이 재직부서+파견부서 양쪽에 잡히면 UNION이 2행 → empSeq 기준 dedupe 필수
      SELECT r.empSeq, r.empName, r.deptSeq, ISNULL(d.DeptName, '') AS deptName
      FROM (
        SELECT A.empSeq, MIN(A.empName) AS empName, MIN(A.deptSeq) AS deptSeq
        FROM (
          SELECT DISTINCT r0.EmpSeq AS empSeq, ISNULL(r0.EmpName, '') AS empName, r0.DeptSeq AS deptSeq
          FROM _fnAdmEmpOrdResidId(@CompanySeq, @Date) r0
          WHERE r0.RetireDate = '99991231' AND r0.DeptSeq IN (${deptList})
          UNION
          SELECT DISTINCT w.EmpSeq, ISNULL(e.EmpName, ''), w.DispDeptSeq
          FROM EVDM_TPDPOPDailyDispWorker w
          JOIN _TDAEmp e ON e.CompanySeq = w.CompanySeq AND e.EmpSeq = w.EmpSeq
          WHERE w.CompanySeq = @CompanySeq AND w.DispDeptSeq IN (${deptList})
            AND w.StartDate <= @Date AND w.EndDate >= @Date
        ) A
        GROUP BY A.empSeq
      ) r
      LEFT JOIN _TDADept d ON d.CompanySeq = @CompanySeq AND d.DeptSeq = r.deptSeq
      ORDER BY r.empName;

      -- 2) 당일 실적 (사원별 분 합계)
      SELECT k.EmpSeq AS empSeq, ISNULL(SUM(${MIN_EXPR}), 0) AS minutes
      FROM EVDM_TPDPOPDailyWorker k
      JOIN EVDM_TPDPOPDailyWork w
        ON w.CompanySeq = k.CompanySeq AND w.WorkSeq = k.WorkSeq
      WHERE k.CompanySeq = @CompanySeq AND w.FactUnit = @FactUnit
        AND k.WorkingDate = @Date
      GROUP BY k.EmpSeq;

      -- 3) 활성자: 직전 30일(당일 포함) 내 실적 1건 이상
      SELECT DISTINCT k.EmpSeq AS empSeq
      FROM EVDM_TPDPOPDailyWorker k
      JOIN EVDM_TPDPOPDailyWork w
        ON w.CompanySeq = k.CompanySeq AND w.WorkSeq = k.WorkSeq
      WHERE k.CompanySeq = @CompanySeq AND w.FactUnit = @FactUnit
        AND k.WorkingDate BETWEEN
              CONVERT(NVARCHAR(8), DATEADD(day, -@ActiveDays, CONVERT(datetime, @Date, 112)), 112)
          AND @Date;
      `);

    const rs = result.recordsets as sql.IRecordSet<Record<string, unknown>>[];
    return {
      roster: rs[0] as unknown as RosterRaw[],
      actual: rs[1] as unknown as ActualRaw[],
      active: rs[2] as unknown as ActiveRaw[],
    };
  }
}
