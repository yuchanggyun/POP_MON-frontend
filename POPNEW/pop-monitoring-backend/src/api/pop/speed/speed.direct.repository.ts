import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { SpeedRepository } from './speed.repository';
import {
  BottleneckDbRow,
  BottleneckRow,
  CompletedLotDbRow,
  CompletedLotRow,
  CycleTimeDbRow,
  CycleTimeRow,
  DistributionDbRow,
  DistributionRow,
  WaitingDetailDbRow,
  WaitingDetailRow,
  WeeklyTrendDbRow,
  WeeklyTrendRow,
  mapBottleneckRow,
  mapCompletedLotRow,
  mapCycleTimeRow,
  mapDistributionRow,
  mapWaitingDetailRow,
  mapWeeklyTrendRow,
} from './speed.map.util';

/**
 * 구버전 :3001 이식 SQL — READ-ONLY (SELECT만).
 * 원천: E:\spring-evdm-track-with-frontend\frontend\pages\api\
 *   kpi-dashboard.ts #7(306~354행) / bottleneck-analysis.ts(57~196행)
 * EVDM DB 호환성 100(SQL2008) — TRY_CONVERT 금지, ISDATE/ISNUMERIC+CONVERT 패턴 유지.
 *
 * 판정 교정 (프로브 실측 docs/superpowers/specs/2026-07-14-pop-speed-probe.md):
 * 구버전 `WorkStatus=1`(진행)·`EndYN='1'`(완료)은 죽은/오판정 조건.
 *   진행중 = WorkStatus 2000278001(작업중)
 *   완료   = WorkStatus IN (2000278003 자동종료, 2000278004 작업완료)
 *   대기·중단 = 그 외 (0/NULL 미시작, 2000278002 작업중단, 2000278005 비가동행)
 * 미종결 모집단 조건도 동일 교정 (구 EndYN<>'1'은 과거 완료행 유입 결함).
 */

const NOT_ENDED =
  '(W.WorkStatus IS NULL OR W.WorkStatus NOT IN (2000278003, 2000278004))';

/** 사이클타임 — 세션 'HH:MM' 파싱, WorkSeq당 MIN(Fr)~MAX(To), 야간 넘김 보정, 1~1440분 */
const CYCLE_TIME_SQL = `
SET NOCOUNT ON;
DECLARE @Today NCHAR(8) = CONVERT(NCHAR(8), GETDATE(), 112);
DECLARE @FromDate NCHAR(8) = CONVERT(NCHAR(8), DATEADD(DAY, -@Days, GETDATE()), 112);

SELECT
    PT.ProcTypeSeq,
    PT.ProcTypeName,
    CAST(ROUND(AVG(CAST(DurationMin AS FLOAT)) / 60.0, 2) AS DECIMAL(10,2)) AS avgHours,
    COUNT(*) AS sampleN
FROM (
    SELECT W.CompanySeq, W.ProcTypeSeq, W.WorkSeq,
        CASE
            WHEN MIN(FrMin) IS NULL OR MAX(ToMin) IS NULL THEN NULL
            WHEN MIN(FrMin) = MAX(ToMin) THEN NULL
            WHEN MAX(ToMin) > MIN(FrMin) THEN MAX(ToMin) - MIN(FrMin)
            WHEN MAX(ToMin) <= 360 AND MIN(FrMin) >= 1080 THEN MAX(ToMin) + 1440 - MIN(FrMin)
            ELSE NULL
        END AS DurationMin
    FROM (
        SELECT ER.CompanySeq, ER.WorkSeq,
            CASE
                WHEN ER.WorkingHourFr LIKE '[0-2][0-9]:[0-5][0-9]%' AND ISNUMERIC(LEFT(ER.WorkingHourFr, 2)) = 1
                THEN CAST(LEFT(ER.WorkingHourFr, 2) AS INT) * 60 + CAST(SUBSTRING(ER.WorkingHourFr, 4, 2) AS INT)
                WHEN ER.WorkingHourFr LIKE '[0-9]:[0-5][0-9]' AND ISNUMERIC(LEFT(ER.WorkingHourFr, 1)) = 1
                THEN CAST(LEFT(ER.WorkingHourFr, 1) AS INT) * 60 + CAST(RIGHT(ER.WorkingHourFr, 2) AS INT)
                ELSE NULL
            END AS FrMin,
            CASE
                WHEN ER.WorkingHourTo LIKE '[0-2][0-9]:[0-5][0-9]%' AND ISNUMERIC(LEFT(ER.WorkingHourTo, 2)) = 1
                THEN CAST(LEFT(ER.WorkingHourTo, 2) AS INT) * 60 + CAST(SUBSTRING(ER.WorkingHourTo, 4, 2) AS INT)
                WHEN ER.WorkingHourTo LIKE '[0-9]:[0-5][0-9]' AND ISNUMERIC(LEFT(ER.WorkingHourTo, 1)) = 1
                THEN CAST(LEFT(ER.WorkingHourTo, 1) AS INT) * 60 + CAST(RIGHT(ER.WorkingHourTo, 2) AS INT)
                ELSE NULL
            END AS ToMin
        FROM EVDM_TPDPOPDailyWorker ER WITH(NOLOCK)
        WHERE ER.CompanySeq = 1 AND ER.WorkingDate BETWEEN @FromDate AND @Today
    ) AS ER1
    INNER JOIN EVDM_TPDPOPDailyWork W WITH(NOLOCK)
        ON ER1.CompanySeq = W.CompanySeq AND ER1.WorkSeq = W.WorkSeq
    INNER JOIN _TPDMPSDailyProdPlan PP WITH(NOLOCK)
        ON W.CompanySeq = PP.CompanySeq AND W.ProdPlanSeq = PP.ProdPlanSeq
        AND PP.FactUnit = @FactUnit
    WHERE ER1.FrMin IS NOT NULL AND ER1.ToMin IS NOT NULL
    GROUP BY W.CompanySeq, W.ProcTypeSeq, W.WorkSeq
) AS D
INNER JOIN EVDM_TPDPOPProcType PT WITH(NOLOCK)
    ON D.CompanySeq = PT.CompanySeq AND D.ProcTypeSeq = PT.ProcTypeSeq
WHERE D.DurationMin BETWEEN 1 AND 1440
  AND PT.ProcTypeName NOT LIKE N'%비가동%'
  AND PT.ProcTypeName NOT LIKE N'%휴식%'
  AND PT.ProcTypeName NOT LIKE N'%대기%'
GROUP BY PT.ProcTypeSeq, PT.ProcTypeName
HAVING COUNT(*) >= 3
ORDER BY AVG(CAST(DurationMin AS FLOAT)) DESC;
`;

/** 병목 랭킹 — 모집단: 최근 @Days 시작 OR 미종결(교정판정). 비가동 공정 제외 */
const BOTTLENECK_SQL = `
SET DATEFIRST 1;
SET NOCOUNT ON;
DECLARE @FromDate NCHAR(8) = CONVERT(NCHAR(8), DATEADD(DAY, -@Days, GETDATE()), 112);

SELECT
    PT.ProcTypeSeq,
    PT.ProcTypeName,
    AVG(CAST(WorkingDays AS FLOAT)) AS avgWorkingDays,
    MAX(WorkingDays) AS maxWorkingDays,
    SUM(CASE WHEN W.WorkStatus IS NULL OR W.WorkStatus NOT IN (2000278001, 2000278003, 2000278004) THEN 1 ELSE 0 END) AS waitingCount,
    SUM(CASE WHEN W.WorkStatus = 2000278001 THEN 1 ELSE 0 END) AS inProgressCount,
    SUM(CASE WHEN W.WorkStatus IN (2000278003, 2000278004) THEN 1 ELSE 0 END) AS completedCount,
    COUNT(*) AS totalCount
FROM (
    SELECT
        W.CompanySeq, W.ProcTypeSeq, W.WorkStatus,
        CASE
            WHEN W.WorkingSTDate IS NULL OR LEN(W.WorkingSTDate) != 8 OR ISDATE(W.WorkingSTDate) = 0 THEN 0
            WHEN W.WorkingENDDate IS NULL OR LEN(W.WorkingENDDate) != 8 OR ISDATE(W.WorkingENDDate) = 0
            THEN DATEDIFF(DAY, CONVERT(DATE, W.WorkingSTDate, 112), GETDATE())
            WHEN W.WorkingENDDate < W.WorkingSTDate THEN 0
            ELSE DATEDIFF(DAY, CONVERT(DATE, W.WorkingSTDate, 112), CONVERT(DATE, W.WorkingENDDate, 112))
        END AS WorkingDays
    FROM EVDM_TPDPOPDailyWork AS W WITH(NOLOCK)
    WHERE W.CompanySeq = 1 AND W.FactUnit = @FactUnit
      AND (W.WorkingSTDate >= @FromDate OR ${NOT_ENDED})
) AS W
JOIN EVDM_TPDPOPProcType AS PT WITH(NOLOCK)
    ON W.CompanySeq = PT.CompanySeq AND W.ProcTypeSeq = PT.ProcTypeSeq
WHERE PT.ProcTypeName NOT LIKE N'%비가동%'
GROUP BY PT.ProcTypeSeq, PT.ProcTypeName
ORDER BY AVG(CAST(WorkingDays AS FLOAT)) DESC;
`;

/** 주간 추이 — 구버전 그대로 (작업완료 기준은 원본이 EndYN='1' → 교정판정으로 통일) */
const WEEKLY_TREND_SQL = `
SET DATEFIRST 1;
SET NOCOUNT ON;
DECLARE @ThreeMonthsAgo NCHAR(8) = CONVERT(NCHAR(8), DATEADD(DAY, -90, GETDATE()), 112);

SELECT
    PT.ProcTypeName,
    DATEPART(WEEK, CONVERT(DATE, W.WorkingENDDate, 112)) AS weekNum,
    DATEPART(YEAR, CONVERT(DATE, W.WorkingENDDate, 112)) AS weekYear,
    MIN(W.WorkingENDDate) AS weekStart,
    AVG(CAST(
        CASE
            WHEN LEN(W.WorkingSTDate) = 8 AND ISDATE(W.WorkingSTDate) = 1
                 AND LEN(W.WorkingENDDate) = 8 AND ISDATE(W.WorkingENDDate) = 1
                 AND W.WorkingENDDate >= W.WorkingSTDate
            THEN DATEDIFF(DAY, CONVERT(DATE, W.WorkingSTDate, 112), CONVERT(DATE, W.WorkingENDDate, 112))
            ELSE 0
        END AS FLOAT)) AS avgWorkingDays,
    COUNT(*) AS completedCount
FROM EVDM_TPDPOPDailyWork AS W WITH(NOLOCK)
JOIN EVDM_TPDPOPProcType AS PT WITH(NOLOCK)
    ON W.CompanySeq = PT.CompanySeq AND W.ProcTypeSeq = PT.ProcTypeSeq
WHERE W.CompanySeq = 1 AND W.FactUnit = @FactUnit
  AND W.WorkingENDDate >= @ThreeMonthsAgo
  AND W.WorkStatus IN (2000278003, 2000278004)
  AND LEN(W.WorkingENDDate) = 8 AND ISDATE(W.WorkingENDDate) = 1
  AND PT.ProcTypeName NOT LIKE N'%비가동%'
GROUP BY PT.ProcTypeName, DATEPART(YEAR, CONVERT(DATE, W.WorkingENDDate, 112)), DATEPART(WEEK, CONVERT(DATE, W.WorkingENDDate, 112))
ORDER BY PT.ProcTypeName, weekYear, weekNum;
`;

/** 드릴다운: 미종결 호기 목록 — model은 실기종명(_TDAUMinor, in-rate e8803de 관용구) */
const WAITING_DETAIL_SQL = `
SET NOCOUNT ON;

SELECT
    POP.SerialNo,
    RTRIM(ISNULL(MN.MinorName, '')) AS model,
    W.WorkStatus,
    W.WorkingSTDate,
    CASE
        WHEN W.WorkingSTDate IS NULL OR LEN(W.WorkingSTDate) != 8 OR ISDATE(W.WorkingSTDate) = 0 THEN 0
        ELSE DATEDIFF(DAY, CONVERT(DATE, W.WorkingSTDate, 112), GETDATE())
    END AS waitingDays
FROM EVDM_TPDPOPDailyWork AS W WITH(NOLOCK)
JOIN EVDM_TPDPOPDailyProdPlan AS POP WITH(NOLOCK)
    ON W.CompanySeq = POP.CompanySeq AND W.ProdPlanSeq = POP.ProdPlanSeq
LEFT JOIN _TDAUMinor AS MN WITH(NOLOCK)
    ON MN.CompanySeq = W.CompanySeq AND MN.MinorSeq = POP.ModelSeq
JOIN EVDM_TPDPOPProcType AS PT WITH(NOLOCK)
    ON W.CompanySeq = PT.CompanySeq AND W.ProcTypeSeq = PT.ProcTypeSeq
WHERE W.CompanySeq = 1 AND W.FactUnit = @FactUnit
  AND W.ProcTypeSeq = @ProcTypeSeq
  AND ${NOT_ENDED}
ORDER BY
    CASE WHEN W.WorkStatus = 2000278001 THEN 0 ELSE 1 END,
    CASE WHEN W.WorkingSTDate IS NOT NULL AND LEN(W.WorkingSTDate) = 8 AND ISDATE(W.WorkingSTDate) = 1
         THEN DATEDIFF(DAY, CONVERT(DATE, W.WorkingSTDate, 112), GETDATE()) ELSE 0 END DESC;
`;

/** 드릴다운: 소요일 버킷 분포 — 구버전 그대로 (30일 고정) */
const DISTRIBUTION_SQL = `
SET NOCOUNT ON;
DECLARE @MonthAgo NCHAR(8) = CONVERT(NCHAR(8), DATEADD(DAY, -30, GETDATE()), 112);

SELECT
    CASE
        WHEN wd <= 2 THEN '0-2일'
        WHEN wd <= 4 THEN '3-4일'
        WHEN wd <= 6 THEN '5-6일'
        WHEN wd <= 8 THEN '7-8일'
        ELSE '9일+'
    END AS bucket,
    COUNT(*) AS [count]
FROM (
    SELECT
        CASE
            WHEN W.WorkingSTDate IS NULL OR LEN(W.WorkingSTDate) != 8 OR ISDATE(W.WorkingSTDate) = 0 THEN 0
            WHEN W.WorkingENDDate IS NULL OR LEN(W.WorkingENDDate) != 8 OR ISDATE(W.WorkingENDDate) = 0
            THEN DATEDIFF(DAY, CONVERT(DATE, W.WorkingSTDate, 112), GETDATE())
            ELSE DATEDIFF(DAY, CONVERT(DATE, W.WorkingSTDate, 112), CONVERT(DATE, W.WorkingENDDate, 112))
        END AS wd
    FROM EVDM_TPDPOPDailyWork AS W WITH(NOLOCK)
    WHERE W.CompanySeq = 1 AND W.FactUnit = @FactUnit
      AND W.ProcTypeSeq = @ProcTypeSeq
      AND W.WorkingSTDate >= @MonthAgo
) AS sub
WHERE wd >= 0
GROUP BY
    CASE
        WHEN wd <= 2 THEN '0-2일'
        WHEN wd <= 4 THEN '3-4일'
        WHEN wd <= 6 THEN '5-6일'
        WHEN wd <= 8 THEN '7-8일'
        ELSE '9일+'
    END
ORDER BY
    MIN(wd);
`;

/**
 * 완성 로트 — DailyWork 전공정완료 기반 (완성확인 미운영 라인 대체지표).
 * 로트별 전 공정이 자동종료·작업완료면 완성. 마지막 공정완료일이 @Days 이내인 것.
 * ModelSeq/SerialNo는 로트당 대표 1행(OUTER APPLY) → _TDAUMinor 실기종명.
 * (조사: docs/superpowers/specs/2026-07-15-pop-data-reliability-investigation.md §B)
 */
const COMPLETED_LOTS_SQL = `
SET NOCOUNT ON;
DECLARE @From NCHAR(8) = CONVERT(NCHAR(8), DATEADD(DAY, -@Days, GETDATE()), 112);

SELECT TOP 500
    T.ProdPlanSeq,
    RTRIM(ISNULL(MN.MinorName, '')) AS ModelName,
    RTRIM(ISNULL(POP.SerialNo, '')) AS SerialNo,
    T.CompleteDate
FROM (
    SELECT W.ProdPlanSeq,
        COUNT(*) AS totalProcs,
        SUM(CASE WHEN W.WorkStatus IN (2000278003, 2000278004) THEN 1 ELSE 0 END) AS doneProcs,
        MAX(CASE WHEN W.WorkStatus IN (2000278003, 2000278004) THEN W.WorkingENDDate ELSE '' END) AS CompleteDate
    FROM EVDM_TPDPOPDailyWork W WITH(NOLOCK)
    WHERE W.CompanySeq = 1 AND W.FactUnit = @FactUnit
    GROUP BY W.ProdPlanSeq
) T
OUTER APPLY (
    SELECT TOP 1 P.ModelSeq, P.SerialNo
    FROM EVDM_TPDPOPDailyProdPlan P WITH(NOLOCK)
    WHERE P.CompanySeq = 1 AND P.ProdPlanSeq = T.ProdPlanSeq
) POP
LEFT JOIN _TDAUMinor MN WITH(NOLOCK)
    ON MN.CompanySeq = 1 AND MN.MinorSeq = POP.ModelSeq
WHERE T.totalProcs > 0 AND T.doneProcs = T.totalProcs
  AND T.CompleteDate >= @From
ORDER BY T.CompleteDate DESC;
`;

@Injectable()
export class SpeedDirectRepository extends SpeedRepository {
  constructor(
    private readonly mssql: MssqlService,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(SpeedDirectRepository.name);
  }

  private async query<T>(
    text: string,
    inputs: Record<string, number>,
    operation: string,
  ): Promise<T[]> {
    const request = this.mssql.request();
    for (const [name, value] of Object.entries(inputs)) {
      request.input(name, sql.Int, value);
    }
    const startedAt = Date.now();
    const result = await request.query(text);
    const rows = (result.recordset ?? []) as T[];
    this.logger.debug(
      {
        event: 'pop-speed.query',
        operation,
        inputs,
        elapsedMs: Date.now() - startedAt,
        rows: rows.length,
      },
      'query executed',
    );
    return rows;
  }

  async findCycleTimes(
    factUnit: number,
    days: number,
  ): Promise<CycleTimeRow[]> {
    const rows = await this.query<CycleTimeDbRow>(
      CYCLE_TIME_SQL,
      { FactUnit: factUnit, Days: days },
      'cycle_times',
    );
    return rows.map(mapCycleTimeRow);
  }

  async findBottlenecks(
    factUnit: number,
    days: number,
  ): Promise<BottleneckRow[]> {
    const rows = await this.query<BottleneckDbRow>(
      BOTTLENECK_SQL,
      { FactUnit: factUnit, Days: days },
      'bottlenecks',
    );
    return rows.map(mapBottleneckRow);
  }

  async findWeeklyTrend(factUnit: number): Promise<WeeklyTrendRow[]> {
    const rows = await this.query<WeeklyTrendDbRow>(
      WEEKLY_TREND_SQL,
      { FactUnit: factUnit },
      'weekly_trend',
    );
    return rows.map(mapWeeklyTrendRow);
  }

  async findProcessDetail(
    factUnit: number,
    procTypeSeq: number,
  ): Promise<{
    waitingList: WaitingDetailRow[];
    distribution: DistributionRow[];
  }> {
    const [waitingRows, distRows] = await Promise.all([
      this.query<WaitingDetailDbRow>(
        WAITING_DETAIL_SQL,
        { FactUnit: factUnit, ProcTypeSeq: procTypeSeq },
        'waiting_detail',
      ),
      this.query<DistributionDbRow>(
        DISTRIBUTION_SQL,
        { FactUnit: factUnit, ProcTypeSeq: procTypeSeq },
        'distribution',
      ),
    ]);
    return {
      waitingList: waitingRows.map(mapWaitingDetailRow),
      distribution: distRows.map(mapDistributionRow),
    };
  }

  async findCompletedLots(
    factUnit: number,
    days: number,
  ): Promise<CompletedLotRow[]> {
    const rows = await this.query<CompletedLotDbRow>(
      COMPLETED_LOTS_SQL,
      { FactUnit: factUnit, Days: days },
      'completed_lots',
    );
    return rows.map(mapCompletedLotRow);
  }
}
