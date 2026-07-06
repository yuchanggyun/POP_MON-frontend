import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { PinoLogger } from 'nestjs-pino';
import { FabricationDailyWorkRepository } from './daily-work.repository';
import { FeFabricationDailyWorkRowDbDto } from './dto/internal/daily-work-row.db.dto';

const FACT_UNIT = 3;

/**
 * 제관 일일 실적 직조회 (READ-ONLY).
 * 표준 SP evdm_TPDPOPDailyWorkProcDailyWorkingQuery 는 제관을 명시 제외하므로
 * 기초 테이블을 직접 조인한다 (2026-07-06 실DB 검증):
 * - DailyProdPlan 은 공정별 다행 → PoPProcSeq+ProcSeq OUTER APPLY TOP 1 (팬아웃 0 검증)
 * - 인원/공수 원천 = EVDM_TPDPOPDailyWorker (WorkingDate = 조회일)
 */
const ROWS_SQL = `
SELECT
  BP.ProcName,
  ISNULL(MD.MinorName, '') AS ModelName,
  ISNULL(POP.SerialNo, '') AS SerialNo,
  WK.WorkSeq, WK.WorkStatus,
  WKR.EmpSeq, ISNULL(E.EmpName, '') AS EmpName,
  CASE WHEN ISNULL(WKR.TotalWorkingHour, '') = '' THEN 0
       ELSE CAST(LEFT(WKR.TotalWorkingHour, 2) AS INT) * 60
          + CAST(SUBSTRING(WKR.TotalWorkingHour, 4, 2) AS INT) END AS TotalMinutes
FROM EVDM_TPDPOPDailyWork WK
JOIN EVDM_TPDPOPDailyWorker WKR
  ON WK.CompanySeq = WKR.CompanySeq AND WK.WorkSeq = WKR.WorkSeq
JOIN EVDM_TPDPOPBaseProcess BP
  ON BP.CompanySeq = WK.CompanySeq AND BP.ProcSeq = WK.ProcSeq
OUTER APPLY (
  SELECT TOP 1 PP.ModelSeq, PP.SerialNo
  FROM EVDM_TPDPOPDailyProdPlan PP
  WHERE PP.CompanySeq = WK.CompanySeq
    AND PP.PoPProcSeq = WK.PoPProcSeq
    AND PP.ProcSeq = WK.ProcSeq
) POP
LEFT JOIN _TDAUMinor MD ON MD.CompanySeq = WK.CompanySeq AND MD.MinorSeq = POP.ModelSeq
LEFT JOIN _TDAEMP E ON E.CompanySeq = WKR.CompanySeq AND E.EmpSeq = WKR.EmpSeq
WHERE WK.CompanySeq = 1
  AND WK.FactUnit = @factUnit
  AND WKR.WorkingDate = @workingDate
  AND BP.ProcName LIKE N'%제관%'
ORDER BY BP.ProcName, WK.WorkSeq, WKR.EmpSeq
`;

const LATEST_DATE_SQL = `
SELECT MAX(WKR.WorkingDate) AS LatestDate
FROM EVDM_TPDPOPDailyWork WK
JOIN EVDM_TPDPOPDailyWorker WKR
  ON WK.CompanySeq = WKR.CompanySeq AND WK.WorkSeq = WKR.WorkSeq
JOIN EVDM_TPDPOPBaseProcess BP
  ON BP.CompanySeq = WK.CompanySeq AND BP.ProcSeq = WK.ProcSeq
WHERE WK.CompanySeq = 1
  AND WK.FactUnit = @factUnit
  AND WKR.WorkingDate <= @workingDate
  AND BP.ProcName LIKE N'%제관%'
`;

@Injectable()
export class FabricationDailyWorkProcRepository extends FabricationDailyWorkRepository {
  constructor(
    private readonly mssql: MssqlService,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(FabricationDailyWorkProcRepository.name);
  }

  async findDailyRows(
    workingDate: string,
  ): Promise<FeFabricationDailyWorkRowDbDto[]> {
    this.logger.debug(
      {
        event: 'db.query.call',
        operation: 'fe_fabrication_daily_rows',
        workingDate,
      },
      'query daily rows',
    );

    const request = this.mssql.request();
    request.input('factUnit', sql.Int, FACT_UNIT);
    request.input('workingDate', sql.NVarChar(10), workingDate);

    const result = await request.query(ROWS_SQL);
    const rows = (result.recordset ?? []) as FeFabricationDailyWorkRowDbDto[];

    this.logger.debug(
      {
        event: 'db.query.result',
        operation: 'fe_fabrication_daily_rows',
        rowCount: rows.length,
      },
      'query result',
    );

    return rows;
  }

  async findLatestWorkingDate(workingDate: string): Promise<string | null> {
    const request = this.mssql.request();
    request.input('factUnit', sql.Int, FACT_UNIT);
    request.input('workingDate', sql.NVarChar(10), workingDate);

    const result = await request.query(LATEST_DATE_SQL);
    const latest = result.recordset?.[0]?.LatestDate as
      | string
      | null
      | undefined;
    return latest ?? null;
  }
}
