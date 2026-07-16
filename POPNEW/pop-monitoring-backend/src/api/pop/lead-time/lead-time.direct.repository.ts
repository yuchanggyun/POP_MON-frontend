import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { PinoLogger } from 'nestjs-pino';
import { LeadTimeRepository } from './lead-time.repository';
import { LeadTimeUnitDbRow } from './lead-time.analysis.util';
import { CompletionMode } from './lead-time.completion-mode';

/**
 * 완성 호기 리드타임 SQL — comp CTE만 mode로 분기, 나머지 공유.
 * comp는 두 mode 모두 (ProdPlanSeq, cd) 스키마 → 하류 무변경.
 * - fu: 플랜 귀속 FactUnit = DailyWork MIN(FactUnit)
 * - comp(chkinfo): 완성일 = ChkInfo CompleteYN='1' MAX(CompleteDate) (MIN이면 음수화 — HED 실측)
 * - comp(goodin): 완성일 = WorkOrder⋈GoodIn MAX(InDate)
 * - st: 시작일 = DailyWork MIN(WorkingSTDate)
 * - pl: 계획 시작/종료 + ModelSeq/SerialNo (EVDM_TPDPOPDailyProdPlan)
 * - 기종명: _TDAUMinor (POP ModelSeq는 _TDAModel 아님 — 원본 SP 준거)
 * EVDM compat 100 (ISDATE+CONVERT, PERCENTILE_CONT 불가). READ-ONLY.
 */
export function buildCompletedUnitsSql(mode: CompletionMode): string {
  const compCte =
    mode === 'chkinfo'
      ? `comp AS (
  SELECT ProdPlanSeq, MAX(CompleteDate) AS cd
  FROM EVDM_TPDPOPProcTypeChkInfo
  WHERE CompanySeq = 1 AND CompleteYN = '1' AND ISDATE(NULLIF(CompleteDate, '')) = 1
  GROUP BY ProdPlanSeq
)`
      : `comp AS (
  SELECT w.ProdPlanSeq, MAX(g.InDate) AS cd
  FROM _TPDSFCWorkOrder w
  JOIN _TPDSFCGoodIn g ON g.CompanySeq = 1 AND g.WorkOrderSeq = w.WorkOrderSeq
  WHERE w.CompanySeq = 1 AND ISDATE(NULLIF(g.InDate, '')) = 1
  GROUP BY w.ProdPlanSeq
)`;

  return `
SET NOCOUNT ON;
;WITH fu AS (
  SELECT ProdPlanSeq, MIN(FactUnit) AS fu
  FROM EVDM_TPDPOPDailyWork WHERE CompanySeq = 1 GROUP BY ProdPlanSeq
),
${compCte},
st AS (
  SELECT ProdPlanSeq,
         MIN(CASE WHEN ISDATE(NULLIF(WorkingSTDate, '')) = 1
                  THEN CONVERT(date, WorkingSTDate, 112) END) AS stDate
  FROM EVDM_TPDPOPDailyWork WHERE CompanySeq = 1 GROUP BY ProdPlanSeq
),
pl AS (
  SELECT ProdPlanSeq, MIN(ModelSeq) AS ModelSeq, MIN(SerialNo) AS SerialNo,
         MIN(CASE WHEN ISDATE(NULLIF(SrtDate, '')) = 1 THEN CONVERT(date, SrtDate, 112) END) AS pStart,
         MAX(CASE WHEN ISDATE(NULLIF(EndDate, '')) = 1 THEN CONVERT(date, EndDate, 112) END) AS pEnd
  FROM EVDM_TPDPOPDailyProdPlan WHERE CompanySeq = 1 GROUP BY ProdPlanSeq
)
-- CTE는 단일 문장 스코프 — 두 결과셋(본문+음수 카운트)이 공유하도록 temp로 실체화
-- (READ-ONLY 원칙에서 temp 테이블은 허용 — in-rate 배치 선례)
SELECT c.ProdPlanSeq,
       RTRIM(ISNULL(p.SerialNo, '')) AS SerialNo,
       ISNULL(p.ModelSeq, 0) AS ModelSeq,
       RTRIM(ISNULL(mn.MinorName, '')) AS ModelName,
       CONVERT(NCHAR(8), s.stDate, 112) AS StartDate,
       c.cd AS CompleteDate,
       DATEDIFF(DAY, s.stDate, CONVERT(date, c.cd, 112)) AS ActualDays,
       CASE WHEN p.pStart IS NOT NULL AND p.pEnd IS NOT NULL AND p.pEnd >= p.pStart
            THEN DATEDIFF(DAY, p.pStart, p.pEnd) END AS PlannedDays
INTO #base
FROM comp c
JOIN fu f ON f.ProdPlanSeq = c.ProdPlanSeq AND f.fu = @FactUnit
JOIN st s ON s.ProdPlanSeq = c.ProdPlanSeq AND s.stDate IS NOT NULL
LEFT JOIN pl p ON p.ProdPlanSeq = c.ProdPlanSeq
LEFT JOIN (SELECT MinorSeq, MAX(MinorName) AS MinorName
             FROM _TDAUMinor GROUP BY MinorSeq) mn ON mn.MinorSeq = p.ModelSeq
WHERE c.cd >= @FromYmd;

SELECT * FROM #base WHERE ActualDays >= 0 ORDER BY CompleteDate DESC, ProdPlanSeq DESC;
SELECT COUNT(*) AS excludedNegative FROM #base WHERE ActualDays < 0;
`;
}

@Injectable()
export class LeadTimeDirectRepository extends LeadTimeRepository {
  constructor(
    private readonly mssql: MssqlService,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(LeadTimeDirectRepository.name);
  }

  async findCompletedUnits(
    factUnit: number,
    fromYmd: string,
    mode: CompletionMode,
  ): Promise<{ rows: LeadTimeUnitDbRow[]; excludedNegative: number }> {
    if (!Number.isInteger(factUnit) || factUnit < 1 || factUnit > 10) {
      throw new Error(`Invalid factUnit: ${factUnit}`);
    }
    if (!/^\d{8}$/.test(fromYmd)) {
      throw new Error(`Invalid fromYmd: ${fromYmd}`);
    }

    this.logger.debug(
      { event: 'db.query.call', operation: 'lead_time_units', factUnit, fromYmd, mode },
      'query completed units',
    );

    const request = this.mssql.request();
    request.input('FactUnit', sql.Int, factUnit);
    request.input('FromYmd', sql.NChar(8), fromYmd);
    const result = await request.query(buildCompletedUnitsSql(mode));

    const rows = (result.recordsets?.[0] ?? []) as LeadTimeUnitDbRow[];
    const excludedNegative = Number(
      (result.recordsets?.[1]?.[0] as { excludedNegative?: unknown })
        ?.excludedNegative ?? 0,
    );

    this.logger.debug(
      {
        event: 'db.query.result',
        operation: 'lead_time_units',
        rowCount: rows.length,
        excludedNegative,
      },
      'query result',
    );

    return { rows, excludedNegative };
  }
}
