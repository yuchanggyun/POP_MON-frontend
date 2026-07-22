import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import {
  ApplyTargetEntry,
  InsertChangeStep,
  InsertPlanStep,
  PlanKeyRow,
  PlanStepRow,
  TemplateScheduleRow,
  TemplateStepRow,
} from './dto/apply.dto';

const DEFAULT_COMPANY_SEQ = 1;

/**
 * 재적용 repository — 조회는 tx 유무 겸용(tx 지정 시 new sql.Request(tx) 라우팅, TemplateVerRepository.insertApply 동형).
 * 쓰기(DELETE/INSERT)는 반드시 tx 필수. 실측 계약: docs/pop-meta-improve/probe-apply-basedate.md
 * - 날짜류 nchar(16) → 조회 시 RTRIM 필수
 * - SQL2008(EVDM 호환성 100): TRY_CONVERT 불가 → int↔nvarchar 비교는 CONVERT(NVARCHAR, int) 방향
 * - 집계 안에 서브쿼리 불가 → started 플래그는 파생 테이블에서 선계산
 */
@Injectable()
export class ApplyRepository {
  constructor(private readonly mssql: MssqlService) {}

  beginTransaction(): sql.Transaction {
    return new sql.Transaction(this.mssql.getPool());
  }

  private req(tx?: sql.Transaction): sql.Request {
    return tx ? new sql.Request(tx) : this.mssql.request();
  }

  /** 현행 계획 스텝 + 구템플릿 일정 LEFT JOIN(기준일 역산) + DailyWork EXISTS 시작 판정(스펙 §2.3-b 4키). */
  async loadPlanSteps(
    popProcSeq: number,
    prodPlanSeq: number,
    tx?: sql.Transaction,
  ): Promise<PlanStepRow[]> {
    const r = await this.req(tx)
      .input('CompanySeq', sql.Int, DEFAULT_COMPANY_SEQ)
      .input('PoPProcSeq', sql.Int, popProcSeq)
      .input('ProdPlanSeq', sql.Int, prodPlanSeq)
      .query(`
        -- APPLY_PLAN_STEPS
        SELECT P.PoPProcSerl, P.TemplateSeq,
               RTRIM(P.TemplatProcNo) AS TemplatProcNo, RTRIM(P.TemplatToProcNo) AS TemplatToProcNo,
               P.ProcTypeSeq, RTRIM(P.ProcTypeProcNo) AS ProcTypeProcNo,
               RTRIM(P.ProcTypeToProcNo) AS ProcTypeToProcNo,
               P.ProcSeq, P.ProcLocSeq,
               RTRIM(P.SrtDate) AS SrtDate, RTRIM(P.SrtTime) AS SrtTime,
               RTRIM(P.EndDate) AS EndDate, RTRIM(P.EndTime) AS EndTime,
               P.ItemClassSeq, P.ModelSeq, P.SerialNo, P.WorkOrderSeq,
               BP.ProcName,
               RTRIM(TP.WorkStrDay) AS OldWorkStrDay,
               CASE WHEN EXISTS (
                 SELECT 1 FROM EVDM_TPDPOPDailyWork W
                  WHERE W.CompanySeq = P.CompanySeq AND W.ProdPlanSeq = P.ProdPlanSeq
                    AND W.PoPProcSeq = P.PoPProcSeq AND W.ProcTypeSeq = P.ProcTypeSeq
                    AND W.ProcSeq = P.ProcSeq
               ) THEN 1 ELSE 0 END AS Started
        FROM EVDM_TPDPOPDailyProdPlan P
        LEFT JOIN EVDM_TPDPOPBaseProcess BP
          ON BP.CompanySeq = P.CompanySeq AND BP.ProcSeq = P.ProcSeq
        LEFT JOIN EVDM_TPDPOPTemplatePlan TP
          ON TP.CompanySeq = P.CompanySeq AND TP.TemplateSeq = P.TemplateSeq
         AND TP.TemplatProcNo = P.TemplatProcNo AND TP.ProcTypeSeq = P.ProcTypeSeq
         AND TP.ProcTypeProcNo = P.ProcTypeProcNo AND TP.ProcSeq = P.ProcSeq
        WHERE P.CompanySeq = @CompanySeq AND P.PoPProcSeq = @PoPProcSeq AND P.ProdPlanSeq = @ProdPlanSeq
        ORDER BY P.PoPProcSerl
      `);
    return (r.recordset ?? []) as PlanStepRow[];
  }

  /** 새 템플릿 일정 원시 행 — 오염값(R2) 선검증용. 조인 없음(조인 자체가 변환 오류를 낼 수 있어 선행). */
  async loadTemplateSchedule(
    templateSeq: number,
    tx?: sql.Transaction,
  ): Promise<TemplateScheduleRow[]> {
    const r = await this.req(tx)
      .input('CompanySeq', sql.Int, DEFAULT_COMPANY_SEQ)
      .input('TemplateSeq', sql.Int, templateSeq)
      .query(`
        -- APPLY_TEMPLATE_SCHEDULE_RAW
        SELECT RTRIM(TemplatProcNo) AS TemplatProcNo, ProcTypeSeq,
               RTRIM(ProcTypeProcNo) AS ProcTypeProcNo, ProcSeq,
               RTRIM(WorkStrDay) AS WorkStrDay, RTRIM(WorkEndDay) AS WorkEndDay, WorkerQty
        FROM EVDM_TPDPOPTemplatePlan
        WHERE CompanySeq = @CompanySeq AND TemplateSeq = @TemplateSeq
      `);
    return (r.recordset ?? []) as TemplateScheduleRow[];
  }

  /**
   * 새 템플릿 스텝 — evdm_SPDPOPProcPlanAllSave #TMP_Template 조인 충실 이식.
   * ProcLocSeq는 TemplatePlan이 아니라 LocationProc IsDefault='1'(실측 87.7% vs 74.2%).
   * int↔nvarchar 조인은 CONVERT(NVARCHAR, int) 방향(SQL2008 변환 오류 방지).
   */
  async loadNewTemplateSteps(
    templateSeq: number,
    tx?: sql.Transaction,
  ): Promise<TemplateStepRow[]> {
    const r = await this.req(tx)
      .input('CompanySeq', sql.Int, DEFAULT_COMPANY_SEQ)
      .input('TemplateSeq', sql.Int, templateSeq)
      .query(`
        -- APPLY_TEMPLATE_STEPS
        SELECT RTRIM(POP.TemplatProcNo) AS TemplatProcNo,
               CONVERT(NVARCHAR(20), TI.ToProcNo) AS TemplatToProcNo,
               POP.ProcTypeSeq, RTRIM(POP.ProcTypeProcNo) AS ProcTypeProcNo,
               CONVERT(NVARCHAR(20), PI.ToProcNo) AS ProcTypeToProcNo,
               POP.ProcSeq, LP.ProcLocSeq, BP.ProcName,
               RTRIM(POP.WorkStrDay) AS WorkStrDay, RTRIM(POP.WorkStrTime) AS WorkStrTime,
               RTRIM(POP.WorkEndDay) AS WorkEndDay, RTRIM(POP.WorkEndTime) AS WorkEndTime
        FROM EVDM_TPDPOPTemplatePlan AS POP
        JOIN EVDM_TPDPOPTemplateItem AS TI
          ON TI.CompanySeq = POP.CompanySeq AND TI.TemplateSeq = POP.TemplateSeq
         AND RTRIM(POP.TemplatProcNo) = CONVERT(NVARCHAR(20), TI.ProcNo)
        JOIN EVDM_TPDPOPProcTypeItem AS PI
          ON PI.CompanySeq = POP.CompanySeq AND PI.ProcTypeSeq = POP.ProcTypeSeq
         AND RTRIM(POP.ProcTypeProcNo) = CONVERT(NVARCHAR(20), PI.ProcNo)
        JOIN EVDM_TPDPOPBaseProcess AS BP
          ON BP.CompanySeq = POP.CompanySeq AND BP.ProcSeq = POP.ProcSeq
        LEFT JOIN EVDM_TPDPOPLocationProc AS LP
          ON LP.CompanySeq = POP.CompanySeq AND LP.ProcSeq = POP.ProcSeq AND LP.IsDefault = '1'
        WHERE POP.CompanySeq = @CompanySeq AND POP.TemplateSeq = @TemplateSeq
      `);
    return (r.recordset ?? []) as TemplateStepRow[];
  }

  /**
   * 구버전 템플릿 사용 + 미시작 스텝 ≥1 계획 목록 (같은 계보에 더 높은 활성(A) 버전 존재).
   * H-3(리뷰): 단일-템플릿 판정(COUNT(DISTINCT TemplateSeq)=1)은 전체 스텝이 아니라 "미시작(Started=0)"
   * 스텝만 대상으로 한다. 부분 재적용(일부는 keep되어 구 TemplateSeq를 유지, 일부는 새 TemplateSeq로
   * 교체) 이후에는 계획 하나에 TemplateSeq가 2종류(옛것=시작된 keep 스텝, 새것=미시작 스텝) 섞여
   * 있는 게 정상이다 — 전체 행 기준으로 판정하면 그 계획이 영원히 대상 목록에서 사라진다(preview의
   * fromSet도 deleteRows=미시작 스텝 기준으로만 판정하는 것과 동일한 의미론으로 정렬).
   * g.TemplateSeq(= 다음 적용의 "from" 후보)도 동일하게 미시작 스텝 기준으로 뽑는다.
   */
  async loadTargets(): Promise<ApplyTargetEntry[]> {
    const r = await this.mssql
      .request()
      .input('CompanySeq', sql.Int, DEFAULT_COMPANY_SEQ)
      .query(`
        -- APPLY_TARGETS
        SELECT g.PoPProcSeq, g.ProdPlanSeq, g.TemplateSeq, g.Steps, g.StartedSteps,
               g.MinSrtDate, g.MaxEndDate,
               T.TemplateName, V.RootSeq, V.Version,
               NV.TemplateSeq AS LatestTemplateSeq, NV.Version AS LatestVersion
        FROM (
          SELECT s.PoPProcSeq, s.ProdPlanSeq,
                 MIN(CASE WHEN s.Started = 0 THEN s.TemplateSeq END) AS TemplateSeq,
                 COUNT(*) AS Steps, SUM(s.Started) AS StartedSteps,
                 MIN(s.SrtDate) AS MinSrtDate, MAX(s.EndDate) AS MaxEndDate
          FROM (
            SELECT P.PoPProcSeq, P.ProdPlanSeq, P.TemplateSeq,
                   RTRIM(P.SrtDate) AS SrtDate, RTRIM(P.EndDate) AS EndDate,
                   CASE WHEN EXISTS (
                     SELECT 1 FROM EVDM_TPDPOPDailyWork W
                      WHERE W.CompanySeq = P.CompanySeq AND W.ProdPlanSeq = P.ProdPlanSeq
                        AND W.PoPProcSeq = P.PoPProcSeq AND W.ProcTypeSeq = P.ProcTypeSeq
                        AND W.ProcSeq = P.ProcSeq
                   ) THEN 1 ELSE 0 END AS Started
            FROM EVDM_TPDPOPDailyProdPlan P
            WHERE P.CompanySeq = @CompanySeq
          ) s
          GROUP BY s.PoPProcSeq, s.ProdPlanSeq
          -- 미시작(Started=0) 스텝의 TemplateSeq가 단일해야 하고(혼재면 재적용 불가 — preview와 동형),
          -- 미시작 스텝이 ≥1건이어야(전 스텝 시작이면 재적용 대상 아님) 함은 그대로 유지.
          HAVING COUNT(DISTINCT CASE WHEN s.Started = 0 THEN s.TemplateSeq END) = 1
             AND SUM(s.Started) < COUNT(*)
        ) g
        JOIN EVDM_TPDPOPTemplateVer V
          ON V.CompanySeq = @CompanySeq AND V.TemplateSeq = g.TemplateSeq
        JOIN EVDM_TPDPOPTemplateVer NV
          ON NV.CompanySeq = V.CompanySeq AND NV.RootSeq = V.RootSeq AND RTRIM(NV.Status) = 'A'
         AND NV.Version = (SELECT MAX(X.Version) FROM EVDM_TPDPOPTemplateVer X
                            WHERE X.CompanySeq = V.CompanySeq AND X.RootSeq = V.RootSeq
                              AND RTRIM(X.Status) = 'A' AND X.Version > V.Version)
        JOIN EVDM_TPDPOPTemplate T
          ON T.CompanySeq = @CompanySeq AND T.TemplateSeq = g.TemplateSeq
        ORDER BY g.PoPProcSeq DESC, g.ProdPlanSeq DESC
      `);
    const rows = (r.recordset ?? []) as {
      PoPProcSeq: number; ProdPlanSeq: number; TemplateSeq: number; Steps: number;
      StartedSteps: number; MinSrtDate: string; MaxEndDate: string; TemplateName: string;
      RootSeq: number; Version: number; LatestTemplateSeq: number; LatestVersion: number;
    }[];
    return rows.map((row) => ({
      popProcSeq: row.PoPProcSeq,
      prodPlanSeq: row.ProdPlanSeq,
      templateSeq: row.TemplateSeq,
      templateName: row.TemplateName,
      rootSeq: row.RootSeq,
      version: row.Version,
      latestTemplateSeq: row.LatestTemplateSeq,
      latestVersion: row.LatestVersion,
      steps: Number(row.Steps),
      startedSteps: Number(row.StartedSteps),
      unstartedSteps: Number(row.Steps) - Number(row.StartedSteps),
      minSrtDate: row.MinSrtDate,
      maxEndDate: row.MaxEndDate,
    }));
  }

  /** 미시작 행 삭제 — 4열 PK(CompanySeq, PoPProcSeq, PoPProcSerl, ProdPlanSeq) 지정. 영향 행수 반환. */
  async deletePlanRows(
    tx: sql.Transaction,
    popProcSeq: number,
    prodPlanSeq: number,
    serls: number[],
  ): Promise<number> {
    if (serls.length === 0) return 0;
    const req = new sql.Request(tx)
      .input('CompanySeq', sql.Int, DEFAULT_COMPANY_SEQ)
      .input('PoPProcSeq', sql.Int, popProcSeq)
      .input('ProdPlanSeq', sql.Int, prodPlanSeq);
    const params = serls.map((s, i) => {
      req.input(`Serl${i}`, sql.Int, s);
      return `@Serl${i}`;
    });
    const r = await req.query(`
      -- APPLY_DELETE_PLAN_ROWS
      -- 시작 레이스 봉쇄: 재분류(tx 내부) ~ DELETE 사이에 작업자가 DailyWork를 등록하면
      -- NOT EXISTS가 거짓이 되어 해당 행은 삭제되지 않고, 아래 영향행수 검증이 롤백을 유발한다.
      DELETE P
      FROM EVDM_TPDPOPDailyProdPlan P
      WHERE P.CompanySeq = @CompanySeq AND P.PoPProcSeq = @PoPProcSeq AND P.ProdPlanSeq = @ProdPlanSeq
        AND P.PoPProcSerl IN (${params.join(',')})
        AND NOT EXISTS (
          SELECT 1 FROM EVDM_TPDPOPDailyWork W WITH (HOLDLOCK)
           WHERE W.CompanySeq = P.CompanySeq AND W.ProdPlanSeq = P.ProdPlanSeq
             AND W.PoPProcSeq = P.PoPProcSeq AND W.ProcTypeSeq = P.ProcTypeSeq
             AND W.ProcSeq = P.ProcSeq
        )
    `);
    return Array.isArray(r.rowsAffected) ? Number(r.rowsAffected[0] ?? 0) : 0;
  }

  /** 신규 계획행 INSERT — AllSave 컬럼 계약(WorkOrder/ShipDate NULL) 이식. 총 영향 행수 반환. */
  async insertPlanRows(
    tx: sql.Transaction,
    keys: { popProcSeq: number; prodPlanSeq: number },
    rows: InsertPlanStep[],
    userSeq: number,
  ): Promise<number> {
    let affected = 0;
    for (const row of rows) {
      const r = await new sql.Request(tx)
        .input('CompanySeq', sql.Int, DEFAULT_COMPANY_SEQ)
        .input('PoPProcSeq', sql.Int, keys.popProcSeq)
        .input('PoPProcSerl', sql.Int, row.poPProcSerl)
        .input('ProdPlanSeq', sql.Int, keys.prodPlanSeq)
        .input('ItemClassSeq', sql.Int, row.itemClassSeq)
        .input('ModelSeq', sql.Int, row.modelSeq)
        .input('SerialNo', sql.NVarChar(400), row.serialNo)
        .input('TemplateSeq', sql.Int, row.templateSeq)
        .input('TemplatProcNo', sql.NVarChar(100), row.templatProcNo)
        .input('TemplatToProcNo', sql.NVarChar(100), row.templatToProcNo)
        .input('ProcTypeSeq', sql.Int, row.procTypeSeq)
        .input('ProcTypeProcNo', sql.NVarChar(100), row.procTypeProcNo)
        .input('ProcTypeToProcNo', sql.NVarChar(100), row.procTypeToProcNo)
        .input('ProcSeq', sql.Int, row.procSeq)
        .input('ProcLocSeq', sql.Int, row.procLocSeq)
        .input('SrtDate', sql.NChar(16), row.srtDate)
        .input('SrtTime', sql.NChar(16), row.srtTime)
        .input('EndDate', sql.NChar(16), row.endDate)
        .input('EndTime', sql.NChar(16), row.endTime)
        .input('UserSeq', sql.Int, userSeq)
        .query(`
          -- APPLY_INSERT_PLAN_ROW
          INSERT INTO EVDM_TPDPOPDailyProdPlan
            (CompanySeq, PoPProcSeq, PoPProcSerl, ProdPlanSeq, ItemClassSeq, ModelSeq, SerialNo,
             WorkOrderSeq, WorkOrderSerl, TemplateSeq, TemplatProcNo, TemplatToProcNo,
             ProcTypeSeq, ProcTypeProcNo, ProcTypeToProcNo, ProcSeq, ProcLocSeq,
             SrtDate, SrtTime, EndDate, EndTime, ShipDate, LastUserSeq, LastDateTime)
          VALUES
            (@CompanySeq, @PoPProcSeq, @PoPProcSerl, @ProdPlanSeq, @ItemClassSeq, @ModelSeq, @SerialNo,
             NULL, NULL, @TemplateSeq, @TemplatProcNo, @TemplatToProcNo,
             @ProcTypeSeq, @ProcTypeProcNo, @ProcTypeToProcNo, @ProcSeq, @ProcLocSeq,
             @SrtDate, @SrtTime, @EndDate, @EndTime, NULL, @UserSeq, GETDATE())
        `);
      affected += Array.isArray(r.rowsAffected) ? Number(r.rowsAffected[0] ?? 0) : 0;
    }
    return affected;
  }

  /** ChangeSeq 채번 — evdm_SPDPOPProcPlanResultChkProcUpdate 원문 그대로 전역 MAX+1(CompanySeq 필터 없음). */
  async nextChangeSeq(tx: sql.Transaction): Promise<number> {
    const r = await new sql.Request(tx).query(`
      -- APPLY_NEXT_CHANGE_SEQ
      SELECT ISNULL(MAX(ChangeSeq), 0) + 1 AS NextSeq FROM EVDM_TPDPOPDailyProdPlanChange
    `);
    return Number((r.recordset?.[0] as { NextSeq: number } | undefined)?.NextSeq ?? 1);
  }

  /** 변경 전 자료 이력 INSERT — 25컬럼 실측 계약. ChangeSerl은 배치 내 1..n(SP와 동일). */
  async insertChangeRows(
    tx: sql.Transaction,
    changeSeq: number,
    rows: InsertChangeStep[],
    keys: { popProcSeq: number; prodPlanSeq: number },
    userSeq: number,
  ): Promise<number> {
    let affected = 0;
    let serl = 0;
    for (const row of rows) {
      serl += 1;
      const r = await new sql.Request(tx)
        .input('CompanySeq', sql.Int, DEFAULT_COMPANY_SEQ)
        .input('ChangeSeq', sql.Int, changeSeq)
        .input('ChangeSerl', sql.Int, serl)
        .input('PoPProcSeq', sql.Int, keys.popProcSeq)
        .input('PoPProcSerl', sql.Int, row.poPProcSerl)
        .input('ProdPlanSeq', sql.Int, keys.prodPlanSeq)
        .input('TemplateSeq', sql.Int, row.templateSeq)
        .input('TemplatProcNo', sql.NVarChar(100), row.templatProcNo)
        .input('TemplatToProcNo', sql.NVarChar(100), row.templatToProcNo)
        .input('ProcTypeSeq', sql.Int, row.procTypeSeq)
        .input('ProcTypeProcNo', sql.NVarChar(100), row.procTypeProcNo)
        .input('ProcTypeToProcNo', sql.NVarChar(100), row.procTypeToProcNo)
        .input('ProcSeq', sql.Int, row.procSeq)
        .input('ProcLocSeq', sql.Int, row.procLocSeq)
        .input('PrevProcLocSeq', sql.Int, row.prevProcLocSeq)
        .input('SrtDate', sql.NChar(16), row.srtDate)
        .input('SrtTime', sql.NChar(16), row.srtTime)
        .input('EndDate', sql.NChar(16), row.endDate)
        .input('EndTime', sql.NChar(16), row.endTime)
        .input('PrevSrtDate', sql.NChar(16), row.prevSrtDate)
        .input('PrevSrtTime', sql.NChar(16), row.prevSrtTime)
        .input('PrevEndDate', sql.NChar(16), row.prevEndDate)
        .input('PrevEndTime', sql.NChar(16), row.prevEndTime)
        .input('UserSeq', sql.Int, userSeq)
        .query(`
          -- APPLY_INSERT_CHANGE_ROW
          INSERT INTO EVDM_TPDPOPDailyProdPlanChange
            (CompanySeq, ChangeSeq, ChangeSerl, PoPProcSeq, PoPProcSerl, ProdPlanSeq,
             TemplateSeq, TemplatProcNo, TemplatToProcNo, ProcTypeSeq, ProcTypeProcNo, ProcTypeToProcNo,
             ProcSeq, ProcLocSeq, Prev_ProcLocSeq,
             SrtDate, SrtTime, EndDate, EndTime,
             Prev_SrtDate, Prev_SrtTime, Prev_EndDate, Prev_EndTime,
             LastUserSeq, LastDateTime)
          VALUES
            (@CompanySeq, @ChangeSeq, @ChangeSerl, @PoPProcSeq, @PoPProcSerl, @ProdPlanSeq,
             @TemplateSeq, @TemplatProcNo, @TemplatToProcNo, @ProcTypeSeq, @ProcTypeProcNo, @ProcTypeToProcNo,
             @ProcSeq, @ProcLocSeq, @PrevProcLocSeq,
             @SrtDate, @SrtTime, @EndDate, @EndTime,
             @PrevSrtDate, @PrevSrtTime, @PrevEndDate, @PrevEndTime,
             @UserSeq, GETDATE())
        `);
      affected += Array.isArray(r.rowsAffected) ? Number(r.rowsAffected[0] ?? 0) : 0;
    }
    return affected;
  }

  /** 사후 검증용 — 트랜잭션 내 현재 계획행 스냅샷(최소 컬럼). */
  async loadPlanKeyRows(
    tx: sql.Transaction,
    popProcSeq: number,
    prodPlanSeq: number,
  ): Promise<PlanKeyRow[]> {
    const r = await new sql.Request(tx)
      .input('CompanySeq', sql.Int, DEFAULT_COMPANY_SEQ)
      .input('PoPProcSeq', sql.Int, popProcSeq)
      .input('ProdPlanSeq', sql.Int, prodPlanSeq)
      .query(`
        -- APPLY_POST_VERIFY
        SELECT PoPProcSerl, TemplateSeq, RTRIM(SrtDate) AS SrtDate, RTRIM(EndDate) AS EndDate
        FROM EVDM_TPDPOPDailyProdPlan
        WHERE CompanySeq = @CompanySeq AND PoPProcSeq = @PoPProcSeq AND ProdPlanSeq = @ProdPlanSeq
        ORDER BY PoPProcSerl
      `);
    return (r.recordset ?? []) as PlanKeyRow[];
  }

  /** 방금 insertApply한 행의 ApplySeq — 트랜잭션 내 자기 삽입분 조회. */
  async latestApplySeq(
    tx: sql.Transaction,
    keys: { popProcSeq: number; prodPlanSeq: number; toTemplateSeq: number },
  ): Promise<number> {
    const r = await new sql.Request(tx)
      .input('CompanySeq', sql.Int, DEFAULT_COMPANY_SEQ)
      .input('PoPProcSeq', sql.Int, keys.popProcSeq)
      .input('ProdPlanSeq', sql.Int, keys.prodPlanSeq)
      .input('ToTemplateSeq', sql.Int, keys.toTemplateSeq)
      .query(`
        -- APPLY_LATEST_APPLY_SEQ
        SELECT MAX(ApplySeq) AS ApplySeq
        FROM EVDM_TPDPOPTemplateApply
        WHERE CompanySeq = @CompanySeq AND PoPProcSeq = @PoPProcSeq
          AND ProdPlanSeq = @ProdPlanSeq AND ToTemplateSeq = @ToTemplateSeq
      `);
    return Number((r.recordset?.[0] as { ApplySeq: number | null } | undefined)?.ApplySeq ?? 0);
  }
}
