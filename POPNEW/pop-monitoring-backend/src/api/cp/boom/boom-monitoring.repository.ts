import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { BOOM_FLOW } from './boom.zones';
import { TEMPLATE_BOOM, TEMPLATE_CUT_SET, type BoomRawRow } from './boom-monitoring.rules';

/**
 * CP 붐제관 모니터링 — 읽기 전용 조회.
 *
 * 가상지시 실적은 매핑 전까지 실테이블에 없으므로 섀도 4테이블을 직접 읽는다(외주 현황과 같은 이유).
 * 계획행 1건 + **최신 실적행 1건**(`VirtWorkSeq DESC`) — 재시작 다중행 팬아웃 방지.
 * 검사·붐조립 행은 여기서 거르지 않고 규칙(`isStepRow`)이 거르며 `dropped` 로 센다.
 */
const SELECT_ROWS = `
  SELECT O.VirtOrderSeq, O.VirtOrderNo, O.TemplateSeq,
         ISNULL(M.MinorName, '') AS ModelName, O.SerialNo,
         O.SrtDate AS OrderPlanSrt, O.EndDate AS OrderPlanEnd, O.Remark,
         P.ProcLocSeq, P.ProcTypeSeq,
         TRY_CAST(P.ProcTypeProcNo AS int) AS ProcTypeProcNo,
         P.ProcTypeProcNo AS ProcTypeProcNoRaw,
         ISNULL(BP.ProcName, '') AS ProcName,
         P.SrtDate AS PlanSrtDate, P.EndDate AS PlanEndDate,
         W.WorkStatus, W.WorkingSTDate, W.WorkingSTTime, W.WorkingENDDate, W.WorkingENDTime,
         W.EndYN, W.ToTWorkerCNT, W.ToTWorkTime
  FROM EVDM_TPDPOPVirtPlanProc P
  JOIN EVDM_TPDPOPVirtWorkOrder O
    ON O.CompanySeq = P.CompanySeq AND O.VirtOrderSeq = P.VirtOrderSeq
  LEFT JOIN _TDAUMinor M
    ON M.CompanySeq = O.CompanySeq AND M.MinorSeq = O.ModelSeq
  LEFT JOIN EVDM_TPDPOPBaseProcess BP
    ON BP.CompanySeq = P.CompanySeq AND BP.ProcSeq = P.ProcSeq
  OUTER APPLY (
    SELECT TOP 1 X.WorkStatus, X.WorkingSTDate, X.WorkingSTTime, X.WorkingENDDate, X.WorkingENDTime,
                 X.EndYN, X.ToTWorkerCNT, X.ToTWorkTime
    FROM EVDM_TPDPOPVirtDailyWork X
    WHERE X.CompanySeq = P.CompanySeq AND X.VirtOrderSeq = P.VirtOrderSeq
      AND X.ProcTypeSeq = P.ProcTypeSeq AND X.ProcSeq = P.ProcSeq
    ORDER BY X.VirtWorkSeq DESC
  ) AS W
`;

const ZONES_SQL = BOOM_FLOW.join(',');
const TEMPLATES_SQL = `${TEMPLATE_BOOM},${TEMPLATE_CUT_SET}`;

@Injectable()
export class BoomMonitoringRepository {
  constructor(private readonly mssql: MssqlService) {}

  /** 열린 지시(Status=1)의 흐름 9구역 계획행 전부 */
  async fetchOpenBoardRows(): Promise<BoomRawRow[]> {
    const r = await this.mssql.request().query(`
      ${SELECT_ROWS}
      WHERE P.CompanySeq = 1 AND O.Status = 1
        AND O.TemplateSeq IN (${TEMPLATES_SQL})
        AND P.ProcLocSeq IN (${ZONES_SQL})
      ORDER BY O.VirtOrderSeq, P.ProcLocSeq, P.TemplatProcNo
    `);
    return (r.recordset ?? []) as unknown as BoomRawRow[];
  }

  /** 특정 지시들의 행(상태 무관) — 상세 팝업용. 빈 목록이면 빈 배열 */
  async fetchRowsForOrders(orderSeqs: number[]): Promise<BoomRawRow[]> {
    const ids = orderSeqs.map((n) => Number(n)).filter(Number.isInteger);
    if (ids.length === 0) return [];
    const req = this.mssql.request();
    const names = ids.map((id, i) => {
      req.input(`o${i}`, sql.Int, id);
      return `@o${i}`;
    });
    const r = await req.query(`
      ${SELECT_ROWS}
      WHERE P.CompanySeq = 1
        AND O.VirtOrderSeq IN (${names.join(',')})
        AND P.ProcLocSeq IN (${ZONES_SQL})
      ORDER BY O.VirtOrderSeq, P.ProcLocSeq, P.TemplatProcNo
    `);
    return (r.recordset ?? []) as unknown as BoomRawRow[];
  }

  /**
   * 진행률(유효계획 기준) — 집계 뷰 `EVDM_VPDCPJegwanVirtProgress.PctEffective` 를 **그대로** 읽는다.
   * 화면이 따로 계산하면 뷰와 갈린다(공유 계약 5). 뷰는 TS75 만 담으므로 세트는 null.
   * 뷰 조회 실패는 호출측이 삼킨다 — 진행률 하나 때문에 팝업이 죽지 않게.
   */
  async fetchProgressPct(orderSeq: number): Promise<number | null> {
    const req = this.mssql.request();
    req.input('OrderSeq', sql.Int, orderSeq);
    const r = await req.query(`
      SELECT PctEffective FROM EVDM_VPDCPJegwanVirtProgress
      WHERE CompanySeq = 1 AND VirtOrderSeq = @OrderSeq
    `);
    const row = r.recordset?.[0] as { PctEffective?: number | null } | undefined;
    return row?.PctEffective === null || row?.PctEffective === undefined ? null : Number(row.PctEffective);
  }

  /** 열린 세트 지시(TS76)의 Remark — 토큰으로 구성 호기를 되읽는다 */
  async fetchOpenSetRemarks(): Promise<{ orderSeq: number; remark: string | null }[]> {
    const r = await this.mssql.request().query(`
      SELECT VirtOrderSeq, Remark
      FROM EVDM_TPDPOPVirtWorkOrder
      WHERE CompanySeq = 1 AND Status = 1 AND TemplateSeq = ${TEMPLATE_CUT_SET}
    `);
    return ((r.recordset ?? []) as { VirtOrderSeq: number; Remark: string | null }[]).map((x) => ({
      orderSeq: Number(x.VirtOrderSeq),
      remark: x.Remark ?? null,
    }));
  }
}
