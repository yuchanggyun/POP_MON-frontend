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
  FlowSpeedDbRow,
  FlowSpeedRow,
  FlowStepDbRow,
  FlowStepRow,
  StepUnitDbRow,
  StepUnitRow,
  WeeklyTrendDbRow,
  WeeklyTrendRow,
  mapBottleneckRow,
  mapCompletedLotRow,
  mapFlowSpeedRow,
  mapFlowStepRow,
  mapStepUnitRow,
  mapWeeklyTrendRow,
} from './speed.map.util';

/**
 * POP 생산속도 — READ-ONLY (SELECT만).
 * EVDM DB 호환성 100(SQL2008) — TRY_CONVERT·PERCENTILE_CONT 금지(실측 확인),
 * ISDATE/ISNUMERIC+CONVERT 패턴 유지.
 *
 * 2026-07-16 구조 교정 — 구현은 docs/superpowers/specs/2026-07-16-pop-speed-structure-probe.md
 * 실적 1행의 단위는 (ProdPlanSeq, PoPProcSeq, ProcTypeSeq, ProcSeq) 4중키.
 * 구버전은 ProcTypeSeq(=공정흐름)로만 묶어 하위 세부공정(ProcSeq)을 뭉갰고,
 * 아래 4개가 각각 기준을 오염시키고 있었다(전부 실측):
 *   1) 드릴다운이 DailyProdPlan을 ProdPlanSeq만으로 조인 → 계획당 최대 154행 팬아웃
 *      (샤시탑재 미종결 11행이 294행으로 표시)
 *   2) 병목 모집단의 `OR 미종결`이 기간창을 무력화 → 2025년 잔재(평균 115일·최대 238일)가
 *      창내 행(평균 1.97일)과 섞여 평균 27배 왜곡 → 허위 '심각' 배지
 *   3) 사이클타임이 다일 WorkSeq를 날짜 무시하고 시각만 MIN~MAX
 *      (7일 작업이 570분으로 계산 — 실제 2,489분)
 *   4) 사이클타임은 MPS.FactUnit, 병목은 W.FactUnit → 서로 다른 모집단
 *
 * 축을 분리한다:
 *   실작업h  = WorkSeq의 "일별 span 합" 평균 (창내 종료행)
 *   리드타임일 = 창내 종료행 시작~종료
 *   체류일    = live 미종결행 시작~오늘 (평균에 미합산)
 * 60일 무활동 미종결은 화석으로 분리(특장 미종결의 80.5%·AT는 100%가 화석 — 실측).
 */

const COMPANY_SEQ = 1;
/** 60일 무활동 = 화석 (AT 이월·HED WIP과 동일 관용구) */
const FOSSIL_IDLE_DAYS = 60;

const DONE = `W.WorkStatus IN (2000278003, 2000278004)`;
const NOT_ENDED = `(W.WorkStatus IS NULL OR W.WorkStatus NOT IN (2000278003, 2000278004))`;
const IN_PROGRESS = 2000278001;

const VALID_ST = `(LEN(W.WorkingSTDate) = 8 AND ISDATE(W.WorkingSTDate) = 1)`;
const VALID_END = `(LEN(W.WorkingENDDate) = 8 AND ISDATE(W.WorkingENDDate) = 1)`;

/**
 * 기간창 판정 = "그 창 안에 **종료**된 작업". 시작 기준이 아니다.
 * 시작 기준으로 자르면 창 안에 시작해 아직 안 끝난 작업만 남아 리드타임이 짧게 편향된다
 * (완료 처리량 관점이 표준). 창(30일)보다 긴 리드타임이 나올 수 있는데 이는 오염이 아니라
 * 실제 장기 작업이다 — 구버전의 왜곡은 '미종결 잔재가 평균에 섞인 것'이지 장기 작업이 아니었다.
 */
const DONE_IN_WINDOW = `W.WorkingENDDate BETWEEN @From AND @Today`;

/** 표시 제외 공정 — 흐름명·세부공정명 양쪽에 동일 적용(구버전은 카드마다 규칙이 달랐다) */
const EXCLUDE_NAMES = (ptCol: string, bpCol: string): string =>
  `ISNULL(${ptCol}, '') NOT LIKE N'%비가동%' AND ISNULL(${ptCol}, '') NOT LIKE N'%휴식%'
   AND ISNULL(${bpCol}, '') NOT LIKE N'%비가동%' AND ISNULL(${bpCol}, '') NOT LIKE N'%휴식%'`;

/** 'HH:MM' → 분. 구버전 파싱 규칙 그대로 (한자리 시각 허용) */
const toMin = (col: string): string => `
  CASE
    WHEN ${col} LIKE '[0-2][0-9]:[0-5][0-9]%' AND ISNUMERIC(LEFT(${col}, 2)) = 1
    THEN CAST(LEFT(${col}, 2) AS INT) * 60 + CAST(SUBSTRING(${col}, 4, 2) AS INT)
    WHEN ${col} LIKE '[0-9]:[0-5][0-9]' AND ISNUMERIC(LEFT(${col}, 1)) = 1
    THEN CAST(LEFT(${col}, 1) AS INT) * 60 + CAST(RIGHT(${col}, 2) AS INT)
    ELSE NULL
  END`;

const SESSION_SRC = `(
  SELECT ER.CompanySeq, ER.WorkSeq, ER.WorkingDate,
    ${toMin('ER.WorkingHourFr')} AS FrMin,
    ${toMin('ER.WorkingHourTo')} AS ToMin
  FROM EVDM_TPDPOPDailyWorker ER WITH(NOLOCK)
  WHERE ER.CompanySeq = ${COMPANY_SEQ}
)`;

/**
 * WorkSeq별 실작업분 = 일별 span의 합.
 * 날짜별로 MIN(Fr)~MAX(To)를 먼저 접어 작업자 중복을 제거한 뒤 날짜를 가로질러 더한다.
 * 세션 단순합(SUM)은 인시(man-hour)이지 사이클타임이 아니다 — 작업자 다중 세션이
 * 실재하므로(1,243 조합 중 470) 붐조립이 15.7h→49.8h로 3배 부푼다(실측).
 * 야간 넘김은 구버전의 보수적 규칙(To<=06:00 AND Fr>=18:00)만 인정 — 그 밖의 역전은
 * 오타로 보고 0 처리(값을 지어내지 않는다).
 */
const WORK_MIN_SRC = `(
  SELECT S.CompanySeq, S.WorkSeq, SUM(S.daySpan) AS workMin
  FROM (
    SELECT E.CompanySeq, E.WorkSeq, E.WorkingDate,
      CASE
        WHEN MAX(E.ToMin) > MIN(E.FrMin) THEN MAX(E.ToMin) - MIN(E.FrMin)
        WHEN MAX(E.ToMin) <= 360 AND MIN(E.FrMin) >= 1080 THEN MAX(E.ToMin) + 1440 - MIN(E.FrMin)
        ELSE 0
      END AS daySpan
    FROM ${SESSION_SRC} E
    WHERE E.FrMin IS NOT NULL AND E.ToMin IS NOT NULL
    GROUP BY E.CompanySeq, E.WorkSeq, E.WorkingDate
  ) S
  GROUP BY S.CompanySeq, S.WorkSeq
  HAVING SUM(S.daySpan) > 0
)`;

const LAST_SESSION_SRC = `(
  SELECT ER.CompanySeq, ER.WorkSeq, MAX(CONVERT(DATE, ER.WorkingDate, 112)) AS lastSessionDate
  FROM EVDM_TPDPOPDailyWorker ER WITH(NOLOCK)
  WHERE ER.CompanySeq = ${COMPANY_SEQ}
    AND LEN(ER.WorkingDate) = 8 AND ISDATE(ER.WorkingDate) = 1
  GROUP BY ER.CompanySeq, ER.WorkSeq
)`;

/**
 * 실적행 파생값 (@FactUnit 단일 기준 — MPS 조인 제거로 사이클/병목 모집단 통일).
 * 최근 활동일 = MAX(시작일, LastDateTime, 마지막 세션일) → idleDays.
 *
 * doneWindowExpr는 호출부가 명시한다 — 기간창(@From/@Today)을 선언하지 않는 쿼리가
 * 이 베이스를 재사용하면 미선언 변수를 참조하게 되므로, 창이 없는 쿼리는 '1 = 0'을 준다.
 */
const workBaseSrc = (doneWindowExpr: string): string => `(
  SELECT X.*,
    CASE WHEN X.notEnded = 1 AND X.idleDays IS NOT NULL AND X.idleDays <= ${FOSSIL_IDLE_DAYS} THEN 1 ELSE 0 END AS live,
    CASE WHEN X.notEnded = 1 AND (X.idleDays IS NULL OR X.idleDays > ${FOSSIL_IDLE_DAYS}) THEN 1 ELSE 0 END AS fossil
  FROM (
    SELECT W.CompanySeq, W.WorkSeq, W.ProdPlanSeq, W.PoPProcSeq, W.ProcTypeSeq, W.ProcSeq,
      W.WorkStatus, W.WorkingSTDate,
      CASE WHEN ${VALID_ST} AND ${VALID_END} AND W.WorkingENDDate >= W.WorkingSTDate
           THEN DATEDIFF(DAY, CONVERT(DATE, W.WorkingSTDate, 112), CONVERT(DATE, W.WorkingENDDate, 112))
      END AS leadDays,
      CASE WHEN ${VALID_ST}
           THEN DATEDIFF(DAY, CONVERT(DATE, W.WorkingSTDate, 112), GETDATE())
      END AS stayDays,
      CASE WHEN ${DONE} AND ${VALID_END} AND ${doneWindowExpr}
           THEN 1 ELSE 0 END AS doneInWin,
      CASE WHEN ${NOT_ENDED} THEN 1 ELSE 0 END AS notEnded,
      DATEDIFF(DAY, (
        SELECT MAX(d) FROM (VALUES
          (CASE WHEN ${VALID_ST} THEN CONVERT(DATE, W.WorkingSTDate, 112) END),
          (CONVERT(DATE, W.LastDateTime)),
          (LS.lastSessionDate)
        ) AS T(d)
      ), GETDATE()) AS idleDays
    FROM EVDM_TPDPOPDailyWork W WITH(NOLOCK)
    LEFT JOIN ${LAST_SESSION_SRC} LS
      ON LS.CompanySeq = W.CompanySeq AND LS.WorkSeq = W.WorkSeq
    WHERE W.CompanySeq = ${COMPANY_SEQ} AND W.FactUnit = @FactUnit
  ) X
)`;

const WINDOW_DECL = `
SET NOCOUNT ON;
DECLARE @Today NCHAR(8) = CONVERT(NCHAR(8), GETDATE(), 112);
DECLARE @From  NCHAR(8) = CONVERT(NCHAR(8), DATEADD(DAY, -@Days, GETDATE()), 112);`;

/** 공정흐름 랭킹 — 실작업h / 리드타임일 / 체류일 3축 분리 */
const FLOWS_SQL = `${WINDOW_DECL}

SELECT
    PT.ProcTypeSeq,
    RTRIM(PT.ProcTypeName) AS ProcTypeName,
    COUNT(DISTINCT B.ProcSeq) AS stepCount,
    AVG(CASE WHEN B.doneInWin = 1 THEN CAST(WM.workMin AS FLOAT) END) AS avgWorkMin,
    SUM(CASE WHEN B.doneInWin = 1 AND WM.workMin IS NOT NULL THEN 1 ELSE 0 END) AS workSampleN,
    AVG(CASE WHEN B.doneInWin = 1 THEN CAST(B.leadDays AS FLOAT) END) AS avgLeadDays,
    MAX(CASE WHEN B.doneInWin = 1 THEN B.leadDays END) AS maxLeadDays,
    SUM(CASE WHEN B.doneInWin = 1 THEN 1 ELSE 0 END) AS completedCount,
    SUM(CASE WHEN B.live = 1 AND B.WorkStatus = ${IN_PROGRESS} THEN 1 ELSE 0 END) AS inProgressCount,
    SUM(CASE WHEN B.live = 1 AND (B.WorkStatus IS NULL OR B.WorkStatus <> ${IN_PROGRESS}) THEN 1 ELSE 0 END) AS waitingCount,
    SUM(CASE WHEN B.fossil = 1 THEN 1 ELSE 0 END) AS fossilCount,
    MAX(CASE WHEN B.live = 1 THEN B.stayDays END) AS maxStayDays
FROM ${workBaseSrc(DONE_IN_WINDOW)} B
JOIN EVDM_TPDPOPProcType PT WITH(NOLOCK)
    ON PT.CompanySeq = B.CompanySeq AND PT.ProcTypeSeq = B.ProcTypeSeq
LEFT JOIN EVDM_TPDPOPBaseProcess BP WITH(NOLOCK)
    ON BP.CompanySeq = B.CompanySeq AND BP.ProcSeq = B.ProcSeq
LEFT JOIN ${WORK_MIN_SRC} WM
    ON WM.CompanySeq = B.CompanySeq AND WM.WorkSeq = B.WorkSeq
WHERE (B.doneInWin = 1 OR B.notEnded = 1)
  AND ${EXCLUDE_NAMES('PT.ProcTypeName', 'BP.ProcName')}
GROUP BY PT.ProcTypeSeq, PT.ProcTypeName
ORDER BY CASE WHEN AVG(CASE WHEN B.doneInWin = 1 THEN CAST(B.leadDays AS FLOAT) END) IS NULL THEN 1 ELSE 0 END,
         AVG(CASE WHEN B.doneInWin = 1 THEN CAST(B.leadDays AS FLOAT) END) DESC,
         PT.ProcTypeName;`;

/**
 * 세부공정 흐름도 — 흐름 내 순서(ProcTypeItem.ProcNo)대로 단계별 속도.
 * 계획 단계(ProcTypeItem)와 실적 단계(DailyWork)를 합집합으로 세운다:
 * 계획에만 있으면 실적 0으로 표시(흐름도 결번 방지), 실적에만 있으면 procNo=9999(미계획).
 */
const FLOW_STEPS_SQL = `${WINDOW_DECL}

WITH Base AS (
    SELECT B.* FROM ${workBaseSrc(DONE_IN_WINDOW)} B WHERE B.ProcTypeSeq = @ProcTypeSeq
),
PlanStep AS (
    SELECT TI.ProcSeq, MIN(CONVERT(INT, TI.ProcNo)) AS procNo
    FROM EVDM_TPDPOPProcTypeItem TI WITH(NOLOCK)
    WHERE TI.CompanySeq = ${COMPANY_SEQ} AND TI.ProcTypeSeq = @ProcTypeSeq
      AND ISNUMERIC(TI.ProcNo) = 1
    GROUP BY TI.ProcSeq
),
Steps AS (
    SELECT P.ProcSeq, P.procNo FROM PlanStep P
    UNION
    SELECT A.ProcSeq, ISNULL(P.procNo, 9999) AS procNo
    FROM (SELECT DISTINCT ProcSeq FROM Base WHERE doneInWin = 1 OR notEnded = 1) A
    LEFT JOIN PlanStep P ON P.ProcSeq = A.ProcSeq
)
SELECT
    MIN(S.procNo) AS procNo,
    S.ProcSeq,
    RTRIM(ISNULL(BP.ProcName, '')) AS ProcName,
    AVG(CASE WHEN B.doneInWin = 1 THEN CAST(WM.workMin AS FLOAT) END) AS avgWorkMin,
    SUM(CASE WHEN B.doneInWin = 1 AND WM.workMin IS NOT NULL THEN 1 ELSE 0 END) AS workSampleN,
    AVG(CASE WHEN B.doneInWin = 1 THEN CAST(B.leadDays AS FLOAT) END) AS avgLeadDays,
    SUM(CASE WHEN B.doneInWin = 1 THEN 1 ELSE 0 END) AS completedCount,
    SUM(CASE WHEN B.live = 1 AND B.WorkStatus = ${IN_PROGRESS} THEN 1 ELSE 0 END) AS inProgressCount,
    SUM(CASE WHEN B.live = 1 AND (B.WorkStatus IS NULL OR B.WorkStatus <> ${IN_PROGRESS}) THEN 1 ELSE 0 END) AS waitingCount,
    SUM(CASE WHEN B.fossil = 1 THEN 1 ELSE 0 END) AS fossilCount,
    MAX(CASE WHEN B.live = 1 THEN B.stayDays END) AS maxStayDays
FROM Steps S
LEFT JOIN EVDM_TPDPOPBaseProcess BP WITH(NOLOCK)
    ON BP.CompanySeq = ${COMPANY_SEQ} AND BP.ProcSeq = S.ProcSeq
LEFT JOIN Base B
    ON B.ProcSeq = S.ProcSeq AND (B.doneInWin = 1 OR B.notEnded = 1)
LEFT JOIN ${WORK_MIN_SRC} WM
    ON WM.CompanySeq = B.CompanySeq AND WM.WorkSeq = B.WorkSeq
GROUP BY S.ProcSeq, BP.ProcName
ORDER BY MIN(S.procNo), S.ProcSeq;`;

/**
 * 세부공정 미종결 호기 — 4중키 조인(팬아웃 교정).
 * 구버전은 ProdPlanSeq만으로 조인해 계획의 전 공정행과 곱해졌다
 * (샤시탑재 11행 → 294행, 26.7배 — 실측).
 */
const STEP_UNITS_SQL = `
SET NOCOUNT ON;

SELECT
    RTRIM(ISNULL(POP.SerialNo, '')) AS SerialNo,
    RTRIM(ISNULL(MN.MinorName, '')) AS model,
    B.WorkStatus,
    B.WorkingSTDate,
    ISNULL(B.stayDays, 0) AS stayDays,
    ISNULL(B.idleDays, 0) AS idleDays,
    B.fossil AS isFossil
FROM ${workBaseSrc('1 = 0')} B
JOIN EVDM_TPDPOPDailyProdPlan POP WITH(NOLOCK)
    ON POP.CompanySeq = B.CompanySeq
   AND POP.ProdPlanSeq = B.ProdPlanSeq
   AND POP.PoPProcSeq = B.PoPProcSeq
   AND POP.ProcTypeSeq = B.ProcTypeSeq
   AND POP.ProcSeq = B.ProcSeq
LEFT JOIN _TDAUMinor MN WITH(NOLOCK)
    ON MN.CompanySeq = B.CompanySeq AND MN.MinorSeq = POP.ModelSeq
WHERE B.ProcTypeSeq = @ProcTypeSeq
  AND B.ProcSeq = @ProcSeq
  AND B.notEnded = 1
ORDER BY
    B.fossil,
    CASE WHEN B.WorkStatus = ${IN_PROGRESS} THEN 0 ELSE 1 END,
    ISNULL(B.stayDays, 0) DESC;`;

/**
 * 병목 랭킹 (공유 계약 — /monit/overview도 소비. 응답 shape 유지).
 * 오염 교정: avgWorkingDays는 이제 "창내 종료행의 리드타임" 평균이다.
 * 구버전은 `OR 미종결`로 기간창을 무력화해 수년치 잔재를 평균에 섞었다(27배 왜곡).
 * 대기·중단 카운트도 화석을 제외한 live 기준이다(특장 미종결의 80.5%가 화석).
 */
const BOTTLENECK_SQL = `${WINDOW_DECL}

SELECT
    PT.ProcTypeSeq,
    RTRIM(PT.ProcTypeName) AS ProcTypeName,
    ISNULL(AVG(CASE WHEN B.doneInWin = 1 THEN CAST(B.leadDays AS FLOAT) END), 0) AS avgWorkingDays,
    ISNULL(MAX(CASE WHEN B.doneInWin = 1 THEN B.leadDays END), 0) AS maxWorkingDays,
    SUM(CASE WHEN B.live = 1 AND (B.WorkStatus IS NULL OR B.WorkStatus <> ${IN_PROGRESS}) THEN 1 ELSE 0 END) AS waitingCount,
    SUM(CASE WHEN B.live = 1 AND B.WorkStatus = ${IN_PROGRESS} THEN 1 ELSE 0 END) AS inProgressCount,
    SUM(CASE WHEN B.doneInWin = 1 THEN 1 ELSE 0 END) AS completedCount,
    SUM(CASE WHEN B.doneInWin = 1 OR B.live = 1 THEN 1 ELSE 0 END) AS totalCount
FROM ${workBaseSrc(DONE_IN_WINDOW)} B
JOIN EVDM_TPDPOPProcType PT WITH(NOLOCK)
    ON PT.CompanySeq = B.CompanySeq AND PT.ProcTypeSeq = B.ProcTypeSeq
LEFT JOIN EVDM_TPDPOPBaseProcess BP WITH(NOLOCK)
    ON BP.CompanySeq = B.CompanySeq AND BP.ProcSeq = B.ProcSeq
WHERE (B.doneInWin = 1 OR B.live = 1)
  AND ${EXCLUDE_NAMES('PT.ProcTypeName', 'BP.ProcName')}
GROUP BY PT.ProcTypeSeq, PT.ProcTypeName
ORDER BY ISNULL(AVG(CASE WHEN B.doneInWin = 1 THEN CAST(B.leadDays AS FLOAT) END), 0) DESC;`;

/** 주간 추이 — 완료(종료) 작업 기준, 구버전 유지 */
const WEEKLY_TREND_SQL = `
SET DATEFIRST 1;
SET NOCOUNT ON;
DECLARE @ThreeMonthsAgo NCHAR(8) = CONVERT(NCHAR(8), DATEADD(DAY, -90, GETDATE()), 112);

SELECT
    RTRIM(PT.ProcTypeName) AS ProcTypeName,
    DATEPART(WEEK, CONVERT(DATE, W.WorkingENDDate, 112)) AS weekNum,
    DATEPART(YEAR, CONVERT(DATE, W.WorkingENDDate, 112)) AS weekYear,
    MIN(W.WorkingENDDate) AS weekStart,
    AVG(CAST(
        CASE
            WHEN ${VALID_ST} AND W.WorkingENDDate >= W.WorkingSTDate
            THEN DATEDIFF(DAY, CONVERT(DATE, W.WorkingSTDate, 112), CONVERT(DATE, W.WorkingENDDate, 112))
            ELSE 0
        END AS FLOAT)) AS avgWorkingDays,
    COUNT(*) AS completedCount
FROM EVDM_TPDPOPDailyWork AS W WITH(NOLOCK)
JOIN EVDM_TPDPOPProcType AS PT WITH(NOLOCK)
    ON W.CompanySeq = PT.CompanySeq AND W.ProcTypeSeq = PT.ProcTypeSeq
LEFT JOIN EVDM_TPDPOPBaseProcess BP WITH(NOLOCK)
    ON BP.CompanySeq = W.CompanySeq AND BP.ProcSeq = W.ProcSeq
WHERE W.CompanySeq = ${COMPANY_SEQ} AND W.FactUnit = @FactUnit
  AND W.WorkingENDDate >= @ThreeMonthsAgo
  AND ${DONE}
  AND ${VALID_END}
  AND ${EXCLUDE_NAMES('PT.ProcTypeName', 'BP.ProcName')}
GROUP BY PT.ProcTypeName, DATEPART(YEAR, CONVERT(DATE, W.WorkingENDDate, 112)), DATEPART(WEEK, CONVERT(DATE, W.WorkingENDDate, 112))
ORDER BY PT.ProcTypeName, weekYear, weekNum;`;

/**
 * 완성 로트 — DailyWork 전공정완료 기반 (완성확인 미운영 라인 대체지표).
 * (조사: docs/superpowers/specs/2026-07-15-pop-data-reliability-investigation.md §B)
 */
const COMPLETED_LOTS_SQL = `${WINDOW_DECL}

SELECT TOP 500
    T.ProdPlanSeq,
    RTRIM(ISNULL(MN.MinorName, '')) AS ModelName,
    RTRIM(ISNULL(POP.SerialNo, '')) AS SerialNo,
    T.CompleteDate
FROM (
    SELECT W.ProdPlanSeq,
        COUNT(*) AS totalProcs,
        SUM(CASE WHEN ${DONE} THEN 1 ELSE 0 END) AS doneProcs,
        MAX(CASE WHEN ${DONE} THEN W.WorkingENDDate ELSE '' END) AS CompleteDate
    FROM EVDM_TPDPOPDailyWork W WITH(NOLOCK)
    WHERE W.CompanySeq = ${COMPANY_SEQ} AND W.FactUnit = @FactUnit
    GROUP BY W.ProdPlanSeq
) T
OUTER APPLY (
    SELECT TOP 1 P.ModelSeq, P.SerialNo
    FROM EVDM_TPDPOPDailyProdPlan P WITH(NOLOCK)
    WHERE P.CompanySeq = ${COMPANY_SEQ} AND P.ProdPlanSeq = T.ProdPlanSeq
) POP
LEFT JOIN _TDAUMinor MN WITH(NOLOCK)
    ON MN.CompanySeq = ${COMPANY_SEQ} AND MN.MinorSeq = POP.ModelSeq
WHERE T.totalProcs > 0 AND T.doneProcs = T.totalProcs
  AND T.CompleteDate >= @From
ORDER BY T.CompleteDate DESC;`;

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

  async findFlowSpeeds(factUnit: number, days: number): Promise<FlowSpeedRow[]> {
    const rows = await this.query<FlowSpeedDbRow>(
      FLOWS_SQL,
      { FactUnit: factUnit, Days: days },
      'flows',
    );
    return rows.map(mapFlowSpeedRow);
  }

  async findFlowSteps(
    factUnit: number,
    days: number,
    procTypeSeq: number,
  ): Promise<FlowStepRow[]> {
    const rows = await this.query<FlowStepDbRow>(
      FLOW_STEPS_SQL,
      { FactUnit: factUnit, Days: days, ProcTypeSeq: procTypeSeq },
      'flow_steps',
    );
    return rows.map(mapFlowStepRow);
  }

  async findStepUnits(
    factUnit: number,
    procTypeSeq: number,
    procSeq: number,
  ): Promise<StepUnitRow[]> {
    const rows = await this.query<StepUnitDbRow>(
      STEP_UNITS_SQL,
      { FactUnit: factUnit, ProcTypeSeq: procTypeSeq, ProcSeq: procSeq },
      'step_units',
    );
    return rows.map(mapStepUnitRow);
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
