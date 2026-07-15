import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { PinoLogger } from 'nestjs-pino';
import { AtMonitoringRepository } from './at-monitoring.repository';
import {
  AtGridRowDbDto,
  AtLocationDbDto,
  AtPlanActivityDbDto,
  AtPlanRowDbDto,
  AtProcRowDbDto,
  AtStdWorkMinutesDbDto,
  AtWorkTimeDbDto,
} from './dto/internal/at-monitoring.db.dto';

const SP_TODAY_GRID = 'evdm_TPDPOPDailyWorkProcDailyWorkingQueryAt';
const SP_LIVE_STATUS = 'evdm_TPDPOPLiveWorkStatusQueryAT';
const SP_LOCATIONS = 'EVDM_SPDCodeHelpPOPWorkLocation';
const SP_PLANS = 'evdm_SPDNewPOPDailyMultiWorkerProdPlanQuery';
const SP_PROC_ROWS = 'evdm_SPDPOPDailyWorkProcQuery_AT';
const SP_WORK_TIMES = 'evdm_SPDPOPDailyWorkerHistoryQueryBoard';

/**
 * 배치 생산계획 조회 SQL — evdm_SPDNewPOPDailyMultiWorkerProdPlanQuery 본문을
 * 셋기반으로 이식(OPENXML/로케이션 단건 제거). per-location 반복 union과 등가
 * (숫자 multiset 실증 2026-07-15: FU2/3/4 1683/1290/1994행 일치).
 *
 * 원본 SP가 21s 걸린 진짜 원인 = SP 자체의 카테시안 결함:
 *   LEFT OUTER JOIN Evdm_TPDSpecOrderInfo AS BB ON A.CompanySeq = B.CompanySeq
 *                                              AND A.ProdPlanSeq = B.ProdPlanSeq
 * 조인 조건이 BB가 아닌 **B**를 참조 → SpecOrderInfo(1,417행) 전량과 교차곱
 * (#P 15,575행 × 1,417 = 22M 중간행)을 만들고 GROUP BY로 다시 접는다.
 * 시맨틱상 `WHERE ISNULL(BB.DvDate,'')=''` 는 "빈 DvDate 행이 하나라도 존재하면
 * 전 행 통과"라는 전역 조건과 동치(실측: 빈값 795행 → 항상 통과)이므로,
 * 아래 SPEC_ORDER_GUARD 스칼라 검사로 **결과 동일하게** 대체했다(21s→1.1s).
 * 빈 테이블일 때 LEFT JOIN이 NULL→통과시키는 경우까지 NOT EXISTS로 보존.
 *
 * 그 외 단계(#P/#FW/#WK/#PS/#AGG/#WW/#AI)는 SP 로직 그대로를 1패스 셋기반으로
 * 옮긴 것(원본의 per-row OUTER APPLY → 사전집계 조인, 결과 동일).
 * FactUnit=4(AT)만 PlannedQty=WW.OrderQty·ActualQty=ActualInfo, 그 외 0 (SP의
 * IF @FactUnit=4 … ELSE 분기 동일). READ-ONLY.
 */
const SPEC_ORDER_GUARD =
  "(NOT EXISTS (SELECT 1 FROM Evdm_TPDSpecOrderInfo) OR " +
  "EXISTS (SELECT 1 FROM Evdm_TPDSpecOrderInfo WHERE ISNULL(DvDate,'')=''))";

const PLANS_BATCH_SQL = `
SET NOCOUNT ON;
DECLARE @lx XML = @LocsXml;
SELECT l.value('@v','int') AS ProcLocSeq INTO #L FROM @lx.nodes('/L/R') AS T(l);

SELECT DISTINCT A.CompanySeq, A.PoPProcSeq, A.ProdPlanSeq, A.ModelSeq, A.SerialNo,
   A.ProcTypeSeq, A.ProcTypeProcNo, A.ProcSeq, D.ProcLocSeq, A.SrtDate, A.TemplateSeq
INTO #P
FROM EVDM_TPDPOPDailyProdPlan AS A
LEFT OUTER JOIN EVDM_TPDPOPTemplate AS T ON A.CompanySeq=T.CompanySeq AND A.TemplateSeq=T.TemplateSeq
JOIN _TPDMPSDailyProdPlan AS PP ON A.CompanySeq=PP.CompanySeq AND A.ProdPlanSeq=PP.ProdPlanSeq
LEFT OUTER JOIN Evdm_TPDSpecOrderInfo AS B ON A.CompanySeq=B.CompanySeq AND A.ProdPlanSeq=B.ProdPlanSeq
LEFT OUTER JOIN EVDM_TPDPOPBaseProcess AS CC ON A.CompanySeq=CC.CompanySeq AND A.ProcSeq=CC.ProcSeq
LEFT OUTER JOIN EVDM_TPDPOPProcTypeItem AS C ON A.CompanySeq=C.CompanySeq AND A.ProcTypeSeq=C.ProcTypeSeq
LEFT OUTER JOIN EVDM_TPDPOPLocationProc AS D ON A.CompanySeq=D.CompanySeq AND C.ProcSeq=D.ProcSeq AND A.ProcSeq=D.ProcSeq
LEFT OUTER JOIN EVDM_TPDPOPLocation AS E ON C.CompanySeq=D.CompanySeq AND D.ProcLocSeq=E.ProcLocSeq
WHERE A.CompanySeq=@CompanySeq AND PP.FactUnit=@FactUnit
  AND (B.ProdPlanSeq IS NULL OR ISNULL(B.DvDate,'')='');
CREATE INDEX ix_P ON #P (ProdPlanSeq, ProcTypeSeq, ProcSeq);

SELECT W.ProdPlanSeq, W.ProcTypeSeq, W.ProcSeq, MIN(W.WorkSeq) AS WorkSeq
INTO #FW FROM EVDM_TPDPOPDailyWork W
WHERE W.CompanySeq=@CompanySeq AND EXISTS (SELECT 1 FROM #P p WHERE p.ProdPlanSeq=W.ProdPlanSeq)
GROUP BY W.ProdPlanSeq, W.ProcTypeSeq, W.ProcSeq;

SELECT WorkSeq, CASE WHEN MAX(CASE WHEN ProcErrorYN='1' THEN 1 ELSE 0 END)=1 THEN 1 ELSE 0 END AS ProcErrorYN,
   SUM(ISNULL(ActualQty,0)) AS CompletedQty
INTO #WK FROM EVDM_TPDPOPDailyWorker WHERE CompanySeq=@CompanySeq GROUP BY WorkSeq;

SELECT A.ProdPlanSeq, A.ProcSeq, A.ProcLocSeq,
   CASE WHEN ISNULL(K.ProcErrorYN,0)=1 THEN N'공정이상'
        WHEN @FactUnit=4 AND W.WorkStatus=2000278004 AND ISNULL(K.ProcErrorYN,0)=0 THEN
           CASE WHEN ISNULL(B.ProdQty,0)<=ISNULL(K.CompletedQty,0) THEN N'전체완료' ELSE N'부분진행' END
        WHEN W.WorkStatus=2000278001 THEN N'작업중' WHEN W.WorkStatus=2000278002 THEN N'중단'
        WHEN W.WorkStatus=2000278003 THEN N'자동종료' WHEN W.WorkStatus=2000278004 THEN N'완료'
        ELSE N'미진행' END AS ProcStatus
INTO #PS FROM #P A
LEFT JOIN _TPDMPSDailyProdPlan B ON A.CompanySeq=B.CompanySeq AND A.ProdPlanSeq=B.ProdPlanSeq
LEFT JOIN #FW fw ON fw.ProdPlanSeq=A.ProdPlanSeq AND fw.ProcTypeSeq=A.ProcTypeSeq AND fw.ProcSeq=A.ProcSeq
LEFT JOIN EVDM_TPDPOPDailyWork W ON W.CompanySeq=@CompanySeq AND W.WorkSeq=fw.WorkSeq
LEFT JOIN #WK K ON K.WorkSeq=fw.WorkSeq
WHERE A.CompanySeq=@CompanySeq AND B.FactUnit=@FactUnit;

SELECT ProdPlanSeq, ProcLocSeq,
   CASE WHEN SUM(CASE WHEN ProcStatus IN (N'공정이상',N'중단') THEN 1 ELSE 0 END)>0 THEN N'공정이상'
        WHEN SUM(CASE WHEN ProcStatus=N'작업중' THEN 1 ELSE 0 END)>0 THEN N'작업중'
        WHEN SUM(CASE WHEN ProcStatus=N'미진행' THEN 1 ELSE 0 END)=COUNT(*) THEN N'미진행'
        WHEN SUM(CASE WHEN ProcStatus IN (N'전체완료',N'완료',N'자동종료') THEN 1 ELSE 0 END)=COUNT(*) THEN N'완료'
        ELSE N'부분진행' END AS OverallStatus
INTO #AGG FROM #PS GROUP BY ProdPlanSeq, ProcLocSeq;

SELECT F.ProdPlanNo, MIN(WORK.OrderQty) AS OrderQty INTO #WW
FROM _TPDMPSDailyProdPlan AS F WITH(NOLOCK)
JOIN _TPDSFCWorkOrder AS WORK WITH(NOLOCK) ON F.CompanySeq=WORK.CompanySeq AND F.ProdPlanSeq=WORK.ProdPlanSeq
JOIN _TPDROUItemProcRev AS WT WITH(NOLOCK) ON WORK.CompanySeq=WT.CompanySeq AND WORK.AssyItemSeq=WT.ItemSeq
WHERE F.CompanySeq=@CompanySeq AND F.FactUnit=@FactUnit GROUP BY F.ProdPlanNo;

SELECT x.ProdPlanSeq, MIN(x.TotalActualQty) AS MinActualQty INTO #AI FROM (
  SELECT W.ProdPlanSeq, W.ProcSeq, SUM(ISNULL(WR.ActualQty,0)) AS TotalActualQty
  FROM EVDM_TPDPOPDailyWork W INNER JOIN EVDM_TPDPOPDailyWorker WR ON W.WorkSeq=WR.WorkSeq
  WHERE W.CompanySeq=@CompanySeq AND EXISTS (SELECT 1 FROM #P p WHERE p.ProdPlanSeq=W.ProdPlanSeq)
  GROUP BY W.ProdPlanSeq, W.ProcSeq
  UNION ALL
  SELECT pp.ProdPlanSeq, pp.ProcSeq, 0
  FROM (SELECT DISTINCT ProdPlanSeq, ProcSeq FROM #P WHERE CompanySeq=@CompanySeq) pp
  WHERE NOT EXISTS (SELECT 1 FROM EVDM_TPDPOPDailyWork W
                    WHERE W.CompanySeq=@CompanySeq AND W.ProdPlanSeq=pp.ProdPlanSeq AND W.ProcSeq=pp.ProcSeq)
) x GROUP BY x.ProdPlanSeq;

SELECT B.FactUnit, B.ProdPlanSeq, B.ProdPlanNo, A.ModelSeq, C.MinorName AS ModelName, A.SerialNo,
   A.PoPProcSeq, A.ProcLocSeq, A.TemplateSeq, B.ItemSeq, G.ItemNo, G.ItemName,
   CASE WHEN @FactUnit=4 THEN ISNULL(WW.OrderQty,0) ELSE 0 END AS PlannedQty,
   CASE WHEN @FactUnit=4 THEN ISNULL(AI.MinActualQty,0) ELSE 0 END AS ActualQty,
   WS.OverallStatus AS WorkStatusName
FROM #P AS A WITH(NOLOCK)
LEFT OUTER JOIN _TPDMPSDailyProdPlan AS B WITH(NOLOCK) ON A.CompanySeq=B.CompanySeq AND A.ProdPlanSeq=B.ProdPlanSeq
LEFT OUTER JOIN _TDAUMinor AS C WITH(NOLOCK) ON A.CompanySeq=C.CompanySeq AND A.ModelSeq=C.MinorSeq
LEFT OUTER JOIN _TDAItem AS G WITH(NOLOCK) ON A.CompanySeq=G.CompanySeq AND B.ItemSeq=G.ItemSeq
LEFT OUTER JOIN #WW WW ON B.ProdPlanNo=WW.ProdPlanNo
LEFT OUTER JOIN #AI AI ON B.ProdPlanSeq=AI.ProdPlanSeq
LEFT OUTER JOIN #AGG WS ON B.ProdPlanSeq=WS.ProdPlanSeq AND A.ProcLocSeq=WS.ProcLocSeq
WHERE A.CompanySeq=@CompanySeq AND B.FactUnit=@FactUnit AND ${SPEC_ORDER_GUARD}
  AND B.SrtDate>=@StartDate AND B.SrtDate<=@EndDate
  AND EXISTS (SELECT 1 FROM #L l WHERE l.ProcLocSeq=A.ProcLocSeq)
GROUP BY B.FactUnit,B.ProdPlanSeq,B.ProdPlanNo,A.ModelSeq,C.MinorName,A.SerialNo,A.PoPProcSeq,A.ProcLocSeq,
   B.ItemSeq,G.ItemNo,G.ItemName,WW.OrderQty,AI.MinActualQty,WS.OverallStatus,A.TemplateSeq
ORDER BY A.ProcLocSeq, B.ProdPlanNo DESC, C.MinorName, A.SerialNo;
`;

/**
 * 배치 공정행 조회 SQL — evdm_SPDPOPDailyWorkProcQuery_AT 본문을 셋기반으로
 * 이식(OPENXML 단건 파싱 제거). #P(factunit 전량 #temp)를 1회만 빌드하고,
 * (plan,loc) 키 집합 #keys 로 EXISTS 필터해 union을 1왕복에 반환한다.
 * WorkStatusName/집계 CASE·GROUP BY·ORDER BY는 원본 SP와 동일 (등가:
 * per-plan 반복 결과의 숫자 multiset 일치 실증 2026-07-15). READ-ONLY.
 * 공정이상 마커는 원본 N'⚠'(U+26A0)와 동일한 NCHAR(9888).
 */
const PROC_ROWS_BATCH_SQL = `
SET NOCOUNT ON;
DECLARE @x XML = @KeysXml;
SELECT k.value('@p','int') AS ProdPlanSeq, k.value('@l','int') AS ProcLocSeq
INTO #keys
FROM @x.nodes('/K/R') AS T(k);

SELECT DISTINCT A.CompanySeq, A.PoPProcSeq, A.ProdPlanSeq, A.ModelSeq, A.SerialNo,
       A.ProcTypeSeq, A.ProcTypeProcNo, A.ProcSeq, E.ProcLocSeq, A.SrtDate, A.TemplateSeq
INTO #P
FROM EVDM_TPDPOPDailyProdPlan AS A
LEFT OUTER JOIN EVDM_TPDPOPTemplate AS T ON A.CompanySeq=T.CompanySeq AND A.TemplateSeq=T.TemplateSeq
JOIN _TPDMPSDailyProdPlan AS PP ON A.CompanySeq=PP.CompanySeq AND A.ProdPlanSeq=PP.ProdPlanSeq
LEFT OUTER JOIN Evdm_TPDSpecOrderInfo AS B ON A.CompanySeq=B.CompanySeq AND A.ProdPlanSeq=B.ProdPlanSeq
LEFT OUTER JOIN EVDM_TPDPOPBaseProcess AS CC ON A.CompanySeq=CC.CompanySeq AND A.ProcSeq=CC.ProcSeq
LEFT OUTER JOIN EVDM_TPDPOPProcTypeItem AS C ON A.CompanySeq=C.CompanySeq AND A.ProcTypeSeq=C.ProcTypeSeq
LEFT OUTER JOIN EVDM_TPDPOPLocationProc AS D ON A.CompanySeq=D.CompanySeq AND A.ProcSeq=D.ProcSeq
     AND A.ProcTypeSeq=D.ProcTypeSeq AND D.ProcTypeSeq=A.ProcTypeSeq
LEFT OUTER JOIN EVDM_TPDPOPLocation AS E ON C.CompanySeq=D.CompanySeq AND D.ProcLocSeq=E.ProcLocSeq
WHERE A.CompanySeq=@CompanySeq AND PP.FactUnit=@FactUnit
  AND (B.ProdPlanSeq IS NULL OR ISNULL(B.DvDate,'')='')
  AND CASE WHEN @FactUnit=3 THEN CASE WHEN A.ProcSeq<>12 THEN 1 ELSE 0 END ELSE 1 END = 1;

SELECT B.FactUnit, B.ProdPlanSeq, B.ProdPlanNo, A.ModelSeq, C.MinorName AS ModelName, A.SerialNo,
   A.PoPProcSeq, A.ProcTypeProcNo, D.ProcTypeSeq, D.ProcTypeName, E.ProcSeq, A.ProcLocSeq, E.ProcName,
   G.WorkSeq, G.WorkStatus,
   CASE WHEN ISNULL(K.ProcErrorYN,0)=1 THEN N'공정이상'
        WHEN G.WorkStatus=2000278001 THEN N'작업중'
        WHEN B.FactUnit=4 AND G.WorkStatus=2000278004 AND ISNULL(K.ProcErrorYN,0)=0 THEN
           CASE WHEN ISNULL(B.ProdQty,0)<=ISNULL(K.CompletedQty,0) THEN N'전체완료' ELSE N'부분진행' END
        WHEN G.WorkStatus=2000278002 THEN N'중단'
        WHEN G.WorkStatus=2000278003 THEN N'자동종료'
        WHEN G.WorkStatus=2000278004 THEN N'완료'
        WHEN G.WorkStatus IS NULL THEN N'미진행' ELSE N'미진행' END AS WorkStatusName,
   CASE WHEN ISNULL(K.ProcErrorYN,0)<>0 THEN NCHAR(9888) ELSE '' END ProcErrorYN,
   K.WorkingSTDate, K.WorkingENDDate, A.SrtDate AS StartDate, K.TotalWorkingHour,
   B.ProdQty AS PlannedQty, 0 AS ActualQty, K.CompletedQty AS CompletedQty
FROM #P AS A
LEFT OUTER JOIN _TPDMPSDailyProdPlan AS B ON A.CompanySeq=B.CompanySeq AND A.ProdPlanSeq=B.ProdPlanSeq
LEFT OUTER JOIN _TDAUMinor AS C ON A.CompanySeq=C.CompanySeq AND A.ModelSeq=C.MinorSeq
LEFT OUTER JOIN EVDM_TPDPOPProcType AS D ON A.CompanySeq=D.CompanySeq AND A.ProcTypeSeq=D.ProcTypeSeq
LEFT OUTER JOIN EVDM_TPDPOPBaseProcess AS E ON A.CompanySeq=E.CompanySeq AND A.ProcSeq=E.ProcSeq
OUTER APPLY (SELECT TOP 1 WorkSeq, WorkStatus, StopType FROM EVDM_TPDPOPDailyWork
             WHERE ProdPlanSeq=A.ProdPlanSeq AND ProcTypeSeq=A.ProcTypeSeq AND ProcSeq=A.ProcSeq
             ORDER BY WorkSeq DESC) AS G
LEFT OUTER JOIN _TDAUMinor AS H ON H.CompanySeq=@CompanySeq AND G.WorkStatus=H.MinorSeq
LEFT OUTER JOIN (
    SELECT W.ProdPlanSeq, W.ProcTypeSeq, W.ProcSeq,
       MIN(WR.WorkingDate) AS WorkingSTDate, MAX(WR.WorkingDate) AS WorkingENDDate,
       CAST(SUM(CASE WHEN WR.TotalWorkingHour IS NOT NULL AND CHARINDEX(':',WR.TotalWorkingHour)>0
             THEN CAST(LEFT(WR.TotalWorkingHour,CHARINDEX(':',WR.TotalWorkingHour)-1) AS INT)*60+
                  CAST(SUBSTRING(WR.TotalWorkingHour,CHARINDEX(':',WR.TotalWorkingHour)+1,LEN(WR.TotalWorkingHour)) AS INT)
             ELSE 0 END)/60 AS VARCHAR)+':'+
       RIGHT('00'+CAST(SUM(CASE WHEN WR.TotalWorkingHour IS NOT NULL AND CHARINDEX(':',WR.TotalWorkingHour)>0
             THEN CAST(LEFT(WR.TotalWorkingHour,CHARINDEX(':',WR.TotalWorkingHour)-1) AS INT)*60+
                  CAST(SUBSTRING(WR.TotalWorkingHour,CHARINDEX(':',WR.TotalWorkingHour)+1,LEN(WR.TotalWorkingHour)) AS INT)
             ELSE 0 END)%60 AS VARCHAR),2) AS TotalWorkingHour,
       CASE WHEN MAX(CASE WHEN WR.ProcErrorYN='1' THEN 1 ELSE 0 END)=1 THEN 1 ELSE 0 END AS ProcErrorYN,
       SUM(ISNULL(WR.ActualQty,0)) AS CompletedQty
    FROM EVDM_TPDPOPDailyWork W
    INNER JOIN EVDM_TPDPOPDailyWorker WR ON W.CompanySeq=WR.CompanySeq AND W.WorkSeq=WR.WorkSeq
    WHERE W.CompanySeq=@CompanySeq AND W.ProdPlanSeq IN (SELECT ProdPlanSeq FROM #keys)
    GROUP BY W.ProdPlanSeq, W.ProcTypeSeq, W.ProcSeq
) AS K ON A.ProdPlanSeq=K.ProdPlanSeq AND A.ProcTypeSeq=K.ProcTypeSeq AND A.ProcSeq=K.ProcSeq
WHERE A.CompanySeq=@CompanySeq AND B.FactUnit=@FactUnit
  AND EXISTS (SELECT 1 FROM #keys k WHERE k.ProdPlanSeq=A.ProdPlanSeq AND k.ProcLocSeq=A.ProcLocSeq)
GROUP BY B.FactUnit,B.ProdPlanSeq,B.ProdPlanNo,A.ModelSeq,C.MinorName,A.SerialNo,A.PoPProcSeq,
   D.ProcTypeSeq,A.ProcTypeProcNo,D.ProcTypeName,E.ProcSeq,A.ProcLocSeq,E.ProcName,G.WorkSeq,
   G.WorkStatus,K.ProcErrorYN,K.WorkingSTDate,K.WorkingENDDate,A.SrtDate,K.TotalWorkingHour,B.ProdQty,K.CompletedQty
ORDER BY B.ProdPlanSeq, A.ProcLocSeq, CAST(A.ProcTypeProcNo AS INT),
   CASE WHEN ISNULL(K.ProcErrorYN,0)=1 THEN 0 WHEN G.WorkStatus=2000278001 THEN 1
        WHEN G.WorkStatus=2000278002 THEN 2 WHEN G.WorkStatus IS NULL THEN 3
        WHEN G.WorkStatus=2000278004 THEN 4 WHEN G.WorkStatus=2000278003 THEN 5 ELSE 6 END,
   D.ProcTypeSeq, E.ProcSeq;
`;

/** 표준 8파라미터 XML DataBlock1 빌더 (숫자/승인된 리터럴만 삽입) */
const buildXml = (fields: Record<string, number | string>): string =>
  `<ROOT><DataBlock1>` +
  `<WorkingTag>A</WorkingTag>` +
  `<IDX_NO>1</IDX_NO>` +
  `<Status>0</Status>` +
  `<DataSeq>1</DataSeq>` +
  `<Selected>1</Selected>` +
  `<TABLE_NAME>DataBlock1</TABLE_NAME>` +
  `<IsChangedMst>0</IsChangedMst>` +
  Object.entries(fields)
    .map(([key, value]) => `<${key}>${value}</${key}>`)
    .join('') +
  `</DataBlock1></ROOT>`;

const assertSafeInt = (name: string, value: number): number => {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`Invalid ${name}: ${value}`);
  }
  return value;
};

const assertYmd = (name: string, value: string): string => {
  if (!/^\d{8}$/.test(value)) {
    throw new Error(`Invalid ${name}: ${value}`);
  }
  return value;
};

@Injectable()
export class AtMonitoringProcRepository extends AtMonitoringRepository {
  constructor(
    private readonly mssql: MssqlService,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(AtMonitoringProcRepository.name);
  }

  /**
   * 표준 8파라미터 조회 SP 실행 (구버전 /api/TodatAT 시그니처 그대로)
   */
  private async executeStandardQuery<T>(
    sp: string,
    fields: Record<string, number | string>,
    operation: string,
  ): Promise<T[]> {
    this.logger.debug(
      { event: 'db.sp.call', operation, sp, fields },
      'call sp',
    );

    const request = this.mssql.request();
    request.input('xmlDocument', sql.NVarChar(sql.MAX), buildXml(fields));
    request.input('xmlFlags', sql.Int, 2);
    request.input('ServiceSeq', sql.Int, 0);
    request.input('WorkingTag', sql.NVarChar(50), '');
    request.input('CompanySeq', sql.Int, 1);
    request.input('LanguageSeq', sql.Int, 1);
    request.input('UserSeq', sql.Int, 0);
    request.input('PgmSeq', sql.Int, 0);

    const result = await request.execute(sp);
    const rows = (result.recordsets?.[0] ?? result.recordset ?? []) as T[];

    this.logger.debug(
      { event: 'db.sp.result', operation, sp, rowCount: rows.length },
      'sp result',
    );

    return rows;
  }

  async findTodayGrid(factUnit: number): Promise<AtGridRowDbDto[]> {
    return this.executeStandardQuery<AtGridRowDbDto>(
      SP_TODAY_GRID,
      { FactUnit: assertSafeInt('factUnit', factUnit) },
      'at_today_grid',
    );
  }

  async findLiveStatus(factUnit: number): Promise<AtGridRowDbDto[]> {
    return this.executeStandardQuery<AtGridRowDbDto>(
      SP_LIVE_STATUS,
      { FactUnit: assertSafeInt('factUnit', factUnit) },
      'at_live_status',
    );
  }

  /**
   * 작업로케이션 코드헬프 (읽기 전용 — 동적 SELECT만 수행하는 SP, 정의 확인됨).
   * Param1=FactUnit 필터. PageCount는 SET ROWCOUNT로 동작.
   */
  async findLocations(factUnit: number): Promise<AtLocationDbDto[]> {
    assertSafeInt('factUnit', factUnit);

    this.logger.debug(
      { event: 'db.sp.call', operation: 'at_locations', sp: SP_LOCATIONS },
      'call sp',
    );

    const request = this.mssql.request();
    request.input('WorkingTag', sql.NVarChar(1), 'A');
    request.input('LanguageSeq', sql.Int, 1);
    request.input('CodeHelpSeq', sql.Int, 0);
    request.input('DefQueryOption', sql.Int, 1);
    request.input('CodeHelpType', sql.TinyInt, 0);
    request.input('PageCount', sql.Int, 100);
    request.input('CompanySeq', sql.Int, 1);
    request.input('Keyword', sql.NVarChar(50), '');
    request.input('Param1', sql.NVarChar(50), String(factUnit));
    request.input('Param2', sql.NVarChar(50), '');
    request.input('Param3', sql.NVarChar(50), '');
    request.input('Param4', sql.NVarChar(50), '');

    const result = await request.execute(SP_LOCATIONS);
    const rows = (result.recordset ?? []) as AtLocationDbDto[];

    this.logger.debug(
      {
        event: 'db.sp.result',
        operation: 'at_locations',
        rowCount: rows.length,
      },
      'sp result',
    );

    return rows;
  }

  async findPlans(
    factUnit: number,
    procLocSeq: number,
    startDate: string,
    endDate: string,
  ): Promise<AtPlanRowDbDto[]> {
    return this.executeStandardQuery<AtPlanRowDbDto>(
      SP_PLANS,
      {
        FactUnit: assertSafeInt('factUnit', factUnit),
        ProcLocSeq: assertSafeInt('procLocSeq', procLocSeq),
        ModelSeq: 0,
        ItemSeq: 0,
        ProdPlanNo: '',
        StartDate: assertYmd('startDate', startDate),
        EndDate: assertYmd('endDate', endDate),
      },
      'at_plans',
    );
  }

  async findProcRows(
    factUnit: number,
    procLocSeq: number,
    prodPlanSeq: number,
  ): Promise<AtProcRowDbDto[]> {
    return this.executeStandardQuery<AtProcRowDbDto>(
      SP_PROC_ROWS,
      {
        FactUnit: assertSafeInt('factUnit', factUnit),
        ProcLocSeq: assertSafeInt('procLocSeq', procLocSeq),
        ProdPlanSeq: assertSafeInt('prodPlanSeq', prodPlanSeq),
        ProcSeq: 0,
        ModelSeq: 0,
        SerialNo: '',
      },
      'at_proc_rows',
    );
  }

  async findPlansBatch(
    factUnit: number,
    startDate: string,
    endDate: string,
    procLocSeqs: readonly number[],
  ): Promise<AtPlanRowDbDto[]> {
    assertSafeInt('factUnit', factUnit);
    assertYmd('startDate', startDate);
    assertYmd('endDate', endDate);
    if (procLocSeqs.length === 0) return [];

    const nodes = [...new Set(procLocSeqs)].map((seq) => {
      assertSafeInt('procLocSeq', seq);
      return `<R v="${seq}"/>`;
    });
    const locsXml = `<L>${nodes.join('')}</L>`;

    this.logger.debug(
      {
        event: 'db.query.call',
        operation: 'at_plans_batch',
        factUnit,
        locCount: nodes.length,
      },
      'batch plans',
    );

    const request = this.mssql.request();
    request.input('FactUnit', sql.Int, factUnit);
    request.input('CompanySeq', sql.Int, 1);
    request.input('StartDate', sql.NChar(8), startDate);
    request.input('EndDate', sql.NChar(8), endDate);
    request.input('LocsXml', sql.NVarChar(sql.MAX), locsXml);
    const result = await request.query(PLANS_BATCH_SQL);
    const rows = (result.recordset ?? []) as AtPlanRowDbDto[];

    this.logger.debug(
      {
        event: 'db.query.result',
        operation: 'at_plans_batch',
        rowCount: rows.length,
      },
      'batch plans result',
    );

    return rows;
  }

  async findProcRowsBatch(
    factUnit: number,
    keys: ReadonlyArray<{ procLocSeq: number; prodPlanSeq: number }>,
  ): Promise<AtProcRowDbDto[]> {
    assertSafeInt('factUnit', factUnit);
    if (keys.length === 0) return [];

    // 키 dedup + 검증 후 XML 조립 (숫자만 삽입 — 인젝션 여지 없음)
    const seen = new Set<string>();
    const nodes: string[] = [];
    for (const { procLocSeq, prodPlanSeq } of keys) {
      assertSafeInt('procLocSeq', procLocSeq);
      assertSafeInt('prodPlanSeq', prodPlanSeq);
      const sig = `${prodPlanSeq}:${procLocSeq}`;
      if (seen.has(sig)) continue;
      seen.add(sig);
      nodes.push(`<R p="${prodPlanSeq}" l="${procLocSeq}"/>`);
    }
    const keysXml = `<K>${nodes.join('')}</K>`;

    this.logger.debug(
      {
        event: 'db.query.call',
        operation: 'at_proc_rows_batch',
        factUnit,
        keyCount: nodes.length,
      },
      'batch proc rows',
    );

    const request = this.mssql.request();
    request.input('FactUnit', sql.Int, factUnit);
    request.input('CompanySeq', sql.Int, 1);
    request.input('KeysXml', sql.NVarChar(sql.MAX), keysXml);
    const result = await request.query(PROC_ROWS_BATCH_SQL);
    const rows = (result.recordset ?? []) as AtProcRowDbDto[];

    this.logger.debug(
      {
        event: 'db.query.result',
        operation: 'at_proc_rows_batch',
        keyCount: nodes.length,
        rowCount: rows.length,
      },
      'batch proc rows result',
    );

    return rows;
  }

  /**
   * 지정일 작업자 세션 시각 (읽기 전용 조회 SP — 정의 확인됨 2026-07-06).
   * 이 SP는 A.FactUnit 등치 필터라 FactUnit=0 전체조회가 불가하며,
   * QueryDateFr=QueryDateTo=대상일로 해당 일자 세션만 조회한다.
   */
  async findWorkTimes(
    factUnit: number,
    dateYmd: string,
  ): Promise<AtWorkTimeDbDto[]> {
    return this.executeStandardQuery<AtWorkTimeDbDto>(
      SP_WORK_TIMES,
      {
        FactUnit: assertSafeInt('factUnit', factUnit),
        QueryDateFr: assertYmd('dateYmd', dateYmd),
        QueryDateTo: assertYmd('dateYmd', dateYmd),
      },
      'at_work_times',
    );
  }

  /**
   * 플랜별 마지막 POP 작업활동일 — EVDM_TPDPOPDailyWork 직접 집계
   * (읽기 전용 SELECT, 파라미터화). 작업 시작/종료일 중 큰 값의 플랜별
   * 최댓값을 yyyymmdd로 반환한다. 이월 fossil 판정(60일 무활동 컷) 원천.
   */
  async findLastActivityByPlan(
    factUnit: number,
  ): Promise<AtPlanActivityDbDto[]> {
    assertSafeInt('factUnit', factUnit);

    this.logger.debug(
      { event: 'db.query.call', operation: 'at_last_activity' },
      'query last activity',
    );

    const request = this.mssql.request();
    request.input('FactUnit', sql.Int, factUnit);
    const result = await request.query(
      `SELECT ProdPlanSeq,
              MAX(CASE WHEN ISNULL(WorkingENDDate, '') > ISNULL(WorkingSTDate, '')
                       THEN WorkingENDDate ELSE WorkingSTDate END) AS LastActivityDate
         FROM EVDM_TPDPOPDailyWork
        WHERE CompanySeq = 1 AND FactUnit = @FactUnit
        GROUP BY ProdPlanSeq`,
    );
    const rows = (result.recordset ?? []) as AtPlanActivityDbDto[];

    this.logger.debug(
      {
        event: 'db.query.result',
        operation: 'at_last_activity',
        rowCount: rows.length,
      },
      'query result',
    );

    return rows;
  }

  /**
   * 공정별 표준공수(분) — EVDM_TPDPOPProcTypeItem.StdWorkTime × TimeUnit 환산 합.
   * TimeUnit(_TDASMinor 6050): 001 초 / 002 분 / 003 시 / 004 일(8h). 읽기 전용.
   * 마스터라 라인 무관 전량 조회 (납기 리스크 v2 표준 대비 배수 원천).
   */
  async findStdWorkMinutes(): Promise<AtStdWorkMinutesDbDto[]> {
    const result = await this.mssql.request().query(
      `SELECT ProcTypeSeq, ProcSeq,
              CAST(SUM(StdWorkTime * CASE TimeUnit
                       WHEN 6050001 THEN 1.0/60
                       WHEN 6050002 THEN 1
                       WHEN 6050003 THEN 60
                       WHEN 6050004 THEN 480
                       ELSE 1 END) AS FLOAT) AS StdMinutes
         FROM EVDM_TPDPOPProcTypeItem WITH(NOLOCK)
        WHERE CompanySeq = 1 AND StdWorkTime > 0
        GROUP BY ProcTypeSeq, ProcSeq`,
    );
    return (result.recordset ?? []) as AtStdWorkMinutesDbDto[];
  }
}
