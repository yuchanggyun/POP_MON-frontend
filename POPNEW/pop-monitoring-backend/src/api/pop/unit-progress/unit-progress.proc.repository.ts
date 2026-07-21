import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { PinoLogger } from 'nestjs-pino';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import { UnitProgressRepository, UnitsQuery } from './unit-progress.repository';
import {
  buildEnvelope,
  UNIT_PROGRESS_PGM_SEQ,
  UNIT_PROGRESS_SP,
  type DetailInput,
  type RawMpsRow,
  type RawPlanProcRow,
  type RawProgressRow,
  type RawUnitRow,
  type RawWorkerAgg,
  type RawWorkRow,
} from './unit-progress.util';

const COMPANY_SEQ = 1;

/** 작업완료 판정 (스펙 §3.1 — HED 대시보드 실증값) */
const DONE_COND = `(W.EndYN = '1' OR W.WorkStatus = 2000278004)`;

/**
 * 표준공수(분) 파생: EVDM_TPDPOPProcTypeItem.StdWorkTime × TimeUnit 환산.
 * TimeUnit 코드(_TDASMinor MajorSeq 6050): 6050001 초 / 6050002 분 / 6050003 시 / 6050004 일(8h).
 * (ProcTypeSeq, ProcSeq)당 합산 후 분 단위 정수. 라이브 .206 커버리지 609/611(2026-07-15 실측).
 */
const STD_WORK_MIN_CTE = `(
  SELECT ProcTypeSeq, ProcSeq,
         CAST(ROUND(SUM(StdWorkTime * CASE TimeUnit
              WHEN 6050001 THEN 1.0/60 WHEN 6050002 THEN 1
              WHEN 6050003 THEN 60 WHEN 6050004 THEN 480 ELSE 0 END), 0) AS INT) AS StdWorkMin
  FROM EVDM_TPDPOPProcTypeItem WITH(NOLOCK)
  WHERE CompanySeq = ${COMPANY_SEQ} AND StdWorkTime > 0
  GROUP BY ProcTypeSeq, ProcSeq
)`;

@Injectable()
export class UnitProgressProcRepository extends UnitProgressRepository {
  constructor(
    private readonly mssql: MssqlService,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(UnitProgressProcRepository.name);
  }

  /** POP 작업구역이 구성된 생산사업장 (pop-work-entry fetchFactUnits와 동일 소스) */
  async fetchFactUnits(): Promise<{ FactUnit: number; FactUnitName: string }[]> {
    const result = await this.mssql.request().query(`
      SELECT E.FactUnit, E.FactUnitName
      FROM _TDAUMinor A
      JOIN _TDAUMinorValue B ON A.CompanySeq=B.CompanySeq AND A.MajorSeq=B.MajorSeq AND A.MinorSeq=B.MinorSeq AND B.Serl=1000001
      JOIN _TDAUMinorValue D ON A.CompanySeq=D.CompanySeq AND A.MajorSeq=D.MajorSeq AND A.MinorSeq=D.MinorSeq AND D.Serl=1000003
      JOIN _TDAFactUnit E ON B.CompanySeq=E.CompanySeq AND B.ValueSeq=E.FactUnit
      JOIN EVDM_TPDPOPLocation G ON D.CompanySeq=G.CompanySeq AND D.ValueSeq=G.ProcLocSeq
      WHERE A.CompanySeq=1 AND A.MajorSeq=2000301
      GROUP BY E.FactUnit, E.FactUnitName
      ORDER BY E.FactUnit
    `);
    return (result.recordset ?? []) as { FactUnit: number; FactUnitName: string }[];
  }

  /** POP 계획 실존 기종 (스펙 §4 — DISTINCT ModelSeq + _TDAUMinor dedupe 해석) */
  async fetchModels(factUnit: number): Promise<{ ModelSeq: number; ModelName: string }[]> {
    const result = await this.mssql
      .request()
      .input('CompanySeq', sql.Int, COMPANY_SEQ)
      .input('FactUnit', sql.Int, factUnit)
      .query(`
        SELECT P.ModelSeq, MAX(ISNULL(M.MinorName, '')) AS ModelName
        FROM EVDM_TPDPOPDailyProdPlan P WITH(NOLOCK)
        JOIN _TPDMPSDailyProdPlan S WITH(NOLOCK)
          ON S.CompanySeq = P.CompanySeq AND S.ProdPlanSeq = P.ProdPlanSeq
        LEFT JOIN (SELECT MinorSeq, MAX(MinorName) AS MinorName FROM _TDAUMinor GROUP BY MinorSeq) M
          ON M.MinorSeq = P.ModelSeq
        WHERE P.CompanySeq = @CompanySeq
          AND (@FactUnit = 0 OR S.FactUnit = @FactUnit)
          AND P.ModelSeq > 0
        GROUP BY P.ModelSeq
        ORDER BY ModelName
      `);
    return (result.recordset ?? []) as { ModelSeq: number; ModelName: string }[];
  }

  /** 호기 리스트 — 원본 SP1 표준 봉투 EXEC (파리티 게이트 대상) */
  async fetchUnits(q: UnitsQuery): Promise<RawUnitRow[]> {
    const request = this.mssql.request();
    request.input(
      'xmlDocument',
      sql.NVarChar(sql.MAX),
      buildEnvelope({
        FactUnit: q.factUnit,
        ProdPlanMonth: q.month,
        ModelSeq: q.modelSeq,
        SerialNo: q.serialNo,
      }),
    );
    request.input('xmlFlags', sql.Int, 2);
    request.input('ServiceSeq', sql.Int, 0);
    request.input('WorkingTag', sql.NVarChar(10), '');
    request.input('CompanySeq', sql.Int, COMPANY_SEQ);
    request.input('LanguageSeq', sql.Int, 1);
    request.input('UserSeq', sql.Int, 0);
    request.input('PgmSeq', sql.Int, UNIT_PROGRESS_PGM_SEQ);
    const startedAt = Date.now();
    const result = await request.execute(UNIT_PROGRESS_SP);
    this.logger.debug(
      { event: 'unit-progress.sp', sp: UNIT_PROGRESS_SP, elapsedMs: Date.now() - startedAt, rows: result.recordset?.length ?? 0 },
      'SP executed',
    );
    return (result.recordset ?? []) as RawUnitRow[];
  }

  /**
   * 호기별 완료/전체 공정 집계.
   * IN-리스트는 SP1 결과의 ProdPlanSeq(정수)만 — Number.isInteger 가드 후 인라인
   * (기존 deptList 관례. 임의 사용자 입력 아님)
   * EXISTS-in-SUM은 SQL Server 불가(2026-07-14 실DB 실측) → DISTINCT 파생 LEFT JOIN
   * done = 대표상태 기준(완료행 존재∧작업중 없음∧미종결이상 없음) — 상세 buildSummary와
   * 의미 동치(2026-07-14 최종리뷰 I1). 재작업/미종결이상 공존 공정을 done으로 세지 않는다.
   */
  async fetchProgress(prodPlanSeqs: number[]): Promise<RawProgressRow[]> {
    const seqs = prodPlanSeqs.filter((n) => Number.isInteger(n) && n > 0);
    if (seqs.length === 0) return [];
    const list = seqs.join(', ');
    const result = await this.mssql
      .request()
      .input('CompanySeq', sql.Int, COMPANY_SEQ)
      .input('ExcludeLike', sql.NVarChar(50), '%비가동%')
      .query(`
        SELECT P.ProdPlanSeq,
               COUNT(*) AS total,
               SUM(CASE WHEN dw.ProdPlanSeq IS NOT NULL
                         AND wk.ProdPlanSeq IS NULL
                         AND er.ProdPlanSeq IS NULL
                    THEN 1 ELSE 0 END) AS done,
               -- 납기 예측(2026-07-21 스펙): 출하예정 = 공정계획 MAX(EndDate) · 남은표준공수 = 미완료 공정 합
               MAX(P.MaxEndDate) AS shipDate,
               SUM(CASE WHEN dw.ProdPlanSeq IS NOT NULL
                         AND wk.ProdPlanSeq IS NULL
                         AND er.ProdPlanSeq IS NULL
                    THEN 0 ELSE ISNULL(SI.StdWorkMin, 0) END) AS remainStdMin
        FROM (
          -- 표시 제외 공정('비가동' 등)은 진행률 집계에서도 제외 (상세 assembleDetail과 일치)
          SELECT P.ProdPlanSeq, P.PoPProcSeq, P.ProcTypeSeq, P.ProcSeq,
                 MAX(CASE WHEN RTRIM(ISNULL(P.EndDate, '')) LIKE '[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]'
                      THEN RTRIM(P.EndDate) END) AS MaxEndDate
          FROM EVDM_TPDPOPDailyProdPlan P WITH(NOLOCK)
          LEFT JOIN EVDM_TPDPOPProcType PT WITH(NOLOCK)
            ON PT.CompanySeq = P.CompanySeq AND PT.ProcTypeSeq = P.ProcTypeSeq
          LEFT JOIN EVDM_TPDPOPBaseProcess BP WITH(NOLOCK)
            ON BP.CompanySeq = P.CompanySeq AND BP.ProcSeq = P.ProcSeq
          LEFT JOIN EVDM_TPDPOPLocation L WITH(NOLOCK)
            ON L.CompanySeq = P.CompanySeq AND L.ProcLocSeq = P.ProcLocSeq
          WHERE P.CompanySeq = @CompanySeq
            AND P.ProdPlanSeq IN (${list})
            AND ISNULL(PT.ProcTypeName, '') NOT LIKE @ExcludeLike
            AND ISNULL(BP.ProcName, '') NOT LIKE @ExcludeLike
            AND ISNULL(L.ProcLocName, '') NOT LIKE @ExcludeLike
          GROUP BY P.ProdPlanSeq, P.PoPProcSeq, P.ProcTypeSeq, P.ProcSeq
        ) P
        LEFT JOIN ${STD_WORK_MIN_CTE} SI
          ON SI.ProcTypeSeq = P.ProcTypeSeq AND SI.ProcSeq = P.ProcSeq
        LEFT JOIN (
          SELECT DISTINCT W.ProdPlanSeq, W.PoPProcSeq, W.ProcTypeSeq, W.ProcSeq
          FROM EVDM_TPDPOPDailyWork W WITH(NOLOCK)
          WHERE W.CompanySeq = @CompanySeq
            AND ${DONE_COND}
        ) dw
          ON dw.ProdPlanSeq = P.ProdPlanSeq
         AND dw.PoPProcSeq = P.PoPProcSeq
         AND dw.ProcTypeSeq = P.ProcTypeSeq
         AND dw.ProcSeq = P.ProcSeq
        LEFT JOIN (
          SELECT DISTINCT W.ProdPlanSeq, W.PoPProcSeq, W.ProcTypeSeq, W.ProcSeq
          FROM EVDM_TPDPOPDailyWork W WITH(NOLOCK)
          WHERE W.CompanySeq = @CompanySeq
            AND LEN(ISNULL(RTRIM(W.WorkingSTDate), '')) > 0
            AND NOT ${DONE_COND}
        ) wk
          ON wk.ProdPlanSeq = P.ProdPlanSeq
         AND wk.PoPProcSeq = P.PoPProcSeq
         AND wk.ProcTypeSeq = P.ProcTypeSeq
         AND wk.ProcSeq = P.ProcSeq
        LEFT JOIN (
          SELECT DISTINCT W.ProdPlanSeq, W.PoPProcSeq, W.ProcTypeSeq, W.ProcSeq
          FROM EVDM_TPDPOPDailyWork W WITH(NOLOCK)
          JOIN EVDM_TPDPOPProcErrorInfo E WITH(NOLOCK)
            ON E.CompanySeq = W.CompanySeq AND E.WorkSeq = W.WorkSeq
          WHERE W.CompanySeq = @CompanySeq
            AND LEN(ISNULL(RTRIM(E.ClosedDate), '')) = 0
        ) er
          ON er.ProdPlanSeq = P.ProdPlanSeq
         AND er.PoPProcSeq = P.PoPProcSeq
         AND er.ProcTypeSeq = P.ProcTypeSeq
         AND er.ProcSeq = P.ProcSeq
        GROUP BY P.ProdPlanSeq
      `);
    return (result.recordset ?? []) as RawProgressRow[];
  }

  /** 상세 4방: 계획공정행 / 실적행 / 작업분 합계 / 미종결 이상 + MPS 단건 */
  async fetchDetail(prodPlanSeq: number): Promise<DetailInput> {
    const req = (): sql.Request =>
      this.mssql
        .request()
        .input('CompanySeq', sql.Int, COMPANY_SEQ)
        .input('ProdPlanSeq', sql.Int, prodPlanSeq);

    const [plan, work, worker, err, mps] = await Promise.all([
      req().query(`
        SELECT P.PoPProcSeq, P.ProcTypeSeq, P.ProcSeq, P.ProcLocSeq,
               L.ProcLocName, PT.ProcTypeName, BP.ProcName,
               TI.ProcNo, TI.ToProcNo,
               P.SrtDate, P.SrtTime, P.EndDate, P.EndTime,
               P.ModelSeq, MAX(ISNULL(M.MinorName, '')) AS ModelName, P.SerialNo,
               MAX(SI.StdWorkMin) AS StdWorkMin
        FROM EVDM_TPDPOPDailyProdPlan P WITH(NOLOCK)
        JOIN EVDM_TPDPOPTemplateItem TI WITH(NOLOCK)
          ON TI.CompanySeq = P.CompanySeq AND TI.TemplateSeq = P.TemplateSeq AND TI.ProcNo = P.TemplatProcNo
        JOIN EVDM_TPDPOPProcType PT WITH(NOLOCK)
          ON PT.CompanySeq = P.CompanySeq AND PT.ProcTypeSeq = P.ProcTypeSeq
        LEFT JOIN EVDM_TPDPOPLocation L WITH(NOLOCK)
          ON L.CompanySeq = P.CompanySeq AND L.ProcLocSeq = P.ProcLocSeq
        LEFT JOIN EVDM_TPDPOPBaseProcess BP WITH(NOLOCK)
          ON BP.CompanySeq = P.CompanySeq AND BP.ProcSeq = P.ProcSeq
        LEFT JOIN (SELECT MinorSeq, MAX(MinorName) AS MinorName FROM _TDAUMinor GROUP BY MinorSeq) M
          ON M.MinorSeq = P.ModelSeq
        LEFT JOIN ${STD_WORK_MIN_CTE} SI
          ON SI.ProcTypeSeq = P.ProcTypeSeq AND SI.ProcSeq = P.ProcSeq
        WHERE P.CompanySeq = @CompanySeq AND P.ProdPlanSeq = @ProdPlanSeq
        GROUP BY P.PoPProcSeq, P.ProcTypeSeq, P.ProcSeq, P.ProcLocSeq,
                 L.ProcLocName, PT.ProcTypeName, BP.ProcName, TI.ProcNo, TI.ToProcNo,
                 P.SrtDate, P.SrtTime, P.EndDate, P.EndTime, P.ModelSeq, P.SerialNo
        ORDER BY CONVERT(INT, TI.ProcNo), CONVERT(INT, TI.ToProcNo)
      `),
      req().query(`
        SELECT W.WorkSeq, W.PoPProcSeq, W.ProcTypeSeq, W.ProcSeq,
               W.WorkingSTDate, W.WorkingSTTime, W.WorkingENDDate, W.WorkingENDTime,
               W.ToTWorkerCNT, W.WorkStatus, W.EndYN, W.StopType
        FROM EVDM_TPDPOPDailyWork W WITH(NOLOCK)
        WHERE W.CompanySeq = @CompanySeq AND W.ProdPlanSeq = @ProdPlanSeq
      `),
      req().query(`
        SELECT WK.WorkSeq,
               SUM(CAST(LEFT(RTRIM(WK.TotalWorkingHour), 2) AS INT) * 60
                 + CAST(SUBSTRING(RTRIM(WK.TotalWorkingHour), 4, 2) AS INT)) AS workMin
        FROM EVDM_TPDPOPDailyWorker WK WITH(NOLOCK)
        JOIN EVDM_TPDPOPDailyWork W WITH(NOLOCK)
          ON W.CompanySeq = WK.CompanySeq AND W.WorkSeq = WK.WorkSeq
        WHERE W.CompanySeq = @CompanySeq AND W.ProdPlanSeq = @ProdPlanSeq
          AND RTRIM(WK.TotalWorkingHour) LIKE '[0-9][0-9]:[0-9][0-9]'
        GROUP BY WK.WorkSeq
      `),
      req().query(`
        SELECT DISTINCT E.WorkSeq
        FROM EVDM_TPDPOPProcErrorInfo E WITH(NOLOCK)
        JOIN EVDM_TPDPOPDailyWork W WITH(NOLOCK)
          ON W.CompanySeq = E.CompanySeq AND W.WorkSeq = E.WorkSeq
        WHERE E.CompanySeq = @CompanySeq AND W.ProdPlanSeq = @ProdPlanSeq
          AND LEN(ISNULL(RTRIM(E.ClosedDate), '')) = 0
      `),
      req().query(`
        SELECT ProdPlanNo, FactUnit, SrtDate, EndDate
        FROM _TPDMPSDailyProdPlan WITH(NOLOCK)
        WHERE CompanySeq = @CompanySeq AND ProdPlanSeq = @ProdPlanSeq
      `),
    ]);

    return {
      planRows: (plan.recordset ?? []) as RawPlanProcRow[],
      workRows: (work.recordset ?? []) as RawWorkRow[],
      workerAggs: (worker.recordset ?? []) as RawWorkerAgg[],
      openErrorWorkSeqs: ((err.recordset ?? []) as { WorkSeq: number }[]).map((r) => r.WorkSeq),
      mps: ((mps.recordset ?? []) as RawMpsRow[])[0] ?? null,
    };
  }
}
