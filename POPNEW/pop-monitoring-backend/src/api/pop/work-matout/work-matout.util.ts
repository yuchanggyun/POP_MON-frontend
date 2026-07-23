import { escapeXml } from 'src/common/utils/xml.util';

/**
 * READ-ONLY SP 화이트리스트.
 *
 * 원화면 PgmSeq 2003742 (POP자재출고 작업지시 공수 조회_evdm)의 조회 본체 1종 +
 * 조회조건 코드헬프(생산사업장) 1종만 등록.
 * 저장 체인(_SCOMCloseItemCheck/_SPDSFCWorkReportCheck·Save·MatOutSave/
 * _SLGLotNoMasterCheck·Save/_SCOMSourceDailySave/_SLGInOutDailyBatch, K-WF
 * ServiceSeq=2894)는 helptext 미열람·probe 대상 제외 — 절대 등재 금지.
 * (근거: .tmp/pop-web-batch1/briefs/pop-web-batch1-work-matout-brief.md §A·H.3)
 */
export const WORK_MATOUT_SP_WHITELIST = {
  // 조회 본체 — chain.txt §1/§3 PgmMethodSeq=1, ServiceSeq=2003174, MethodSeq=9
  evdm_TPDPOPDailyWorkMatOutQuery: { serviceSeq: 2003174 },
  // 코드헬프 — 생산사업장 (proc-type-work 모듈과 동일 codeHelpSeq, 이 모듈 자체 등재)
  _SCACodeHelpFactUnit: { codeHelpSeq: 60001 },
} as const;

export type WorkMatoutWhitelistedSp = keyof typeof WORK_MATOUT_SP_WHITELIST;

export const WORK_MATOUT_PGM_SEQ = 2003742;

export function assertWorkMatoutSpWhitelisted(
  spName: string,
): asserts spName is WorkMatoutWhitelistedSp {
  if (!(spName in WORK_MATOUT_SP_WHITELIST)) {
    throw new Error(`SP not whitelisted (read-only gate): ${spName}`);
  }
}

/** K-System 표준 조회 봉투: <ROOT><DataBlock1>…</DataBlock1></ROOT> */
export function buildEnvelope(fields: Record<string, unknown>): string {
  const inner = Object.entries(fields)
    .map(([k, v]) => `<${k}>${escapeXml(v)}</${k}>`)
    .join('');
  return `<ROOT><DataBlock1>${inner}</DataBlock1></ROOT>`;
}

/**
 * 브리프 D표: WorkingDate 생략 시 SP가 빈 6자리 문자열과 비교해 자재출고 분기
 * 사실상 0건이 되므로, 웹 기본값은 당월(YYYYMM)로 채운다.
 */
export function currentYearMonth(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}${m}`;
}

/* ------------------------------------------------------------------ */
/* 원천 행 계약 (브리프 C표 — .206 evdm_TPDPOPDailyWorkMatOutQuery 15컬럼)   */
/* ------------------------------------------------------------------ */

/** SP 원본 결과 행 (PascalCase, 사용 컬럼만 타이핑) */
export interface RawWorkMatoutRow {
  WorkOrderSeq: number;
  WorkOrderSerl: number;
  WorkOrderNoMat: string | null;
  WorkOrderNo: string | null;
  ProdPlanNo: string | null;
  /** YYYYMM 6자 (브리프 C표) */
  WorkingDate: string | null;
  ModelName: string | null;
  SerialNo: string | null;
  ProcTypeName: string | null;
  TemplatProcNo: string | null;
  /** 'HH:MM' 계산식 문자열 */
  ToTalWorkTime: string | null;
  AllToTalWorkTime: string | null;
  /** A/B/C/D/E/Z (브리프 H.2 — E/Z는 원화면 색상 분기 없음) */
  Flag: string | null;
  OKQty: number | null;
  AllOKQty: number | null;
}

/** 웹 화면 표시용 행 (camelCase, 날짜류 문자열 그대로 유지) */
export interface WorkMatoutRow {
  workOrderSeq: number;
  workOrderSerl: number;
  workOrderNoMat: string | null;
  workOrderNo: string | null;
  prodPlanNo: string | null;
  workingDate: string | null;
  modelName: string | null;
  serialNo: string | null;
  procTypeName: string | null;
  templatProcNo: string | null;
  toTalWorkTime: string | null;
  allToTalWorkTime: string | null;
  flag: string | null;
  okQty: number | null;
  allOKQty: number | null;
}

/** SP 원본 행 → 웹 표시 행 순수 매핑 함수 (테스트 대상) */
export function mapWorkMatoutRow(raw: RawWorkMatoutRow): WorkMatoutRow {
  return {
    workOrderSeq: raw.WorkOrderSeq,
    workOrderSerl: raw.WorkOrderSerl,
    workOrderNoMat: raw.WorkOrderNoMat ?? null,
    workOrderNo: raw.WorkOrderNo ?? null,
    prodPlanNo: raw.ProdPlanNo ?? null,
    workingDate: raw.WorkingDate ?? null,
    modelName: raw.ModelName ?? null,
    serialNo: raw.SerialNo ?? null,
    procTypeName: raw.ProcTypeName ?? null,
    templatProcNo: raw.TemplatProcNo ?? null,
    toTalWorkTime: raw.ToTalWorkTime ?? null,
    allToTalWorkTime: raw.AllToTalWorkTime ?? null,
    flag: raw.Flag ?? null,
    okQty: raw.OKQty ?? null,
    allOKQty: raw.AllOKQty ?? null,
  };
}
