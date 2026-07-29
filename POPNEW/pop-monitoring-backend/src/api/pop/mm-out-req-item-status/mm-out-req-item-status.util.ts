import { escapeXml } from 'src/common/utils/xml.util';

/**
 * READ-ONLY SP 화이트리스트.
 *
 * 원화면 PgmSeq 2003412 (자재출고요청품목현황_evdm / FrmPDSFCWorkReportList3_evdm).
 *
 * 체인 실측(chain_dump.py 2003412 §[3] 직결 ServiceMethodScript):
 *   PgmMethodSeq=1, ServiceSeq=2002910, MethodSeq=1
 *     → EVDM_SPDMMOutReqItemListQuery_NewTestWorkOrd
 *
 * ⚠ 이름에 'Test'가 들어있지만 **이것이 실호출 SP다**. 체인 실측으로 확정했다.
 *   이름만 보고 배제하거나 다른 SP로 바꾸면 오전환이 된다.
 *   반대로 2002757용 EVDM_SPDMMOutReqItemListQuery 로 대체해서도 안 된다
 *   (결과셋 컬럼 구성이 다르다 — 73컬럼 vs 15컬럼).
 *
 * ⚠ 등재 금지: _SPDMMOutReqCancel(취소), EVDM_SPDMMOutReqOutCheck/All(일괄출고체크),
 *   EVDM_SPDMMOutReqShortage, _SCOMConfirm* — 전부 쓰기/상태변경 계열이다.
 *
 * (근거: docs/erp-mm-out-web/recon/2026-07-28-mm-out-menu-recon.md §5 B4)
 */
export const MM_OUT_REQ_ITEM_STATUS_SP_WHITELIST = {
  // ★ 웹은 **`_WEB` 사본**을 호출한다 (사장 결재분, 2026-07-28 19:53 생성).
  //   원본의 `ORDER BY ITEMNO`(L703)는 단일 비유일키라 동률 구간 순서가 비결정적이다.
  //   사본은 전체 정렬키로 교체 + `TOP (@TopN)` 추가. 원본은 무손상이다.
  EVDM_SPDMMOutReqItemListQuery_NewTestWorkOrd_WEB: { serviceSeq: 2002910 },
  _SCACodeHelpFactUnit: { codeHelpSeq: 60001 },
} as const;

export type MmOutReqItemStatusWhitelistedSp =
  keyof typeof MM_OUT_REQ_ITEM_STATUS_SP_WHITELIST;

export const MM_OUT_REQ_ITEM_STATUS_PGM_SEQ = 2003412;

/** 이 화면이 조회하는 회사. SP 호출·사전 COUNT가 **같은 값**을 써야 한다. */
export const MM_OUT_REQ_ITEM_STATUS_COMPANY_SEQ = 1;

/**
 * 행 예산 — 사전 COUNT 가 이 값을 넘으면 SP 를 아예 실행하지 않는다.
 *
 * 6,000행 ≈ 18.1초(회귀식)로 실행상한 25초 안에 들어온다.
 * 이 화면은 기간 상한이 31일 단일값이고 생산사업장 필수도 아니라,
 * 기간만으로는 전혀 막히지 않는다 — 실측 2026-07 전사업장 31일 = 36,679행(≒106초).
 * 그 구멍을 이 예산이 막는다.
 */
export const MM_OUT_REQ_ITEM_STATUS_ROW_BUDGET = 6000;

/** 조회기간 상한 (일) — SP 실측 5.94초 */
export const MM_OUT_REQ_ITEM_STATUS_MAX_RANGE_DAYS = 31;

/* ------------------------------------------------------------------ */
/* ★ S-10 / S-08 (총괄 확정 2026-07-28)                                  */
/* ------------------------------------------------------------------ */

/**
 * SQL `TOP N` 상한.
 *
 * ✅ **`_WEB` 사본 SP 배포 완료(2026-07-28 19:53, 사장 결재분).**
 *
 * 원본은 `ORDER BY ITEMNO` **단일 비유일키**였다(정의 L703). 자재번호가 같은 행이
 * 여럿이면 그 구간 순서가 실행마다 달라져 S-10이 요구하는 "행을 유일하게 결정하는
 * 키 조합"이 아니었다. 사본은 이를 전체 정렬키로 교체했다:
 *   `ORDER BY A.WorkOrderSeq, A.WorkOrderSerl, A.ItemSeq, A.ItemNo`
 *
 * 이 값은 사본 `..._NewTestWorkOrd_WEB`의 `@TopN` 기본값과 **같은 숫자**여야 한다.
 * 원본 무손상 확인(정의 해시 before/after `6cd8bdfb60547b9e` 동일).
 *
 * ⚠ 앱에서 잘라 `atCap`을 흉내내지 않는다(S-10 재절단 금지). 이제 SQL이 실제로 자른다.
 */
export const MM_OUT_REQ_ITEM_STATUS_SP_TOP_N: number | null = 6000;

/**
 * 요청별 실행 상한(S-08).
 *
 * 실측 근거(.206/evdm 2026-07-28 18:58, 31일 조회):
 *   FU=4 20행/5,368ms · FU=3 331행/6,681ms · FU=2 3,480행/8,139ms
 *   → p95 8.1초. p95×3 = 24.4초이며 풀 상한(30초)보다 짧아 **S-08을 그대로 충족한다.**
 *   (2002757은 충족하지 못한다 — 그쪽 상수 주석 참조)
 */
export const MM_OUT_REQ_ITEM_STATUS_TIMEOUT_MS = Number(
  process.env.MM_OUT_REQ_ITEM_STATUS_TIMEOUT_MS ?? 25_000,
);

export function assertMmOutReqItemStatusSpWhitelisted(
  spName: string,
): asserts spName is MmOutReqItemStatusWhitelistedSp {
  if (!(spName in MM_OUT_REQ_ITEM_STATUS_SP_WHITELIST)) {
    throw new Error(`SP not whitelisted (read-only gate): ${spName}`);
  }
}

/** K-System 표준 조회 봉투 */
export function buildEnvelope(fields: Record<string, unknown>): string {
  const inner = Object.entries(fields)
    .map(([k, v]) => `<${k}>${escapeXml(v)}</${k}>`)
    .join('');
  return `<ROOT><DataBlock1>${inner}</DataBlock1></ROOT>`;
}

/* ------------------------------------------------------------------ */
/* 원천 행 계약 — probe 실측 15컬럼                                      */
/* (sp_probe.py … 2002910 2003412 → rows=893 / elapsed 5,935ms)         */
/* ------------------------------------------------------------------ */

export interface RawMmOutReqItemStatusRow {
  WorkOrderNo: string | null;
  ProdPlanNo: string | null;
  WorkOrderSeq: number | null;
  WorkOrderSerl: number | null;
  AssyItemName: string | null;
  AssyItemNo: string | null;
  OrderQty: number | null;
  ItemName: string | null;
  ItemNo: string | null;
  ItemSeq: number | null;
  Qty: number | null;
  ProgQty: number | null;
  LeftQty: number | null;
  InQty: number | null;
  NotInQty: number | null;
}

export interface MmOutReqItemStatusRow {
  workOrderNo: string | null;
  prodPlanNo: string | null;
  workOrderSeq: number | null;
  workOrderSerl: number | null;
  assyItemName: string | null;
  assyItemNo: string | null;
  orderQty: number | null;
  itemName: string | null;
  itemNo: string | null;
  itemSeq: number | null;
  qty: number | null;
  progQty: number | null;
  leftQty: number | null;
  inQty: number | null;
  notInQty: number | null;
}

/**
 * 행을 식별하는 비즈니스 키 — 페이징 순회 무결성 검증(G1-1)의 PK.
 *
 * 이 결과셋은 작업지시(WorkOrderSeq·Serl) × 자재(ItemSeq) 로 집계된 형태다.
 * ⚠ **정렬용이 아니다.** 앱 계층 정렬은 S-01이 금지한다 — 순서는 SQL이 정한다.
 */
export function mmOutReqItemStatusRowKey(row: MmOutReqItemStatusRow): string {
  return [
    row.workOrderSeq ?? -1,
    row.workOrderSerl ?? -1,
    row.itemSeq ?? -1,
  ].join('-');
}

/** 문자열 정규화 — NCHAR 패딩 트림. object류는 null로 떨어뜨린다 */
function s(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return null;
}

function n(v: unknown): number | null {
  if (v == null || v === '') return null;
  const num = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(num) ? num : null;
}

export function mapMmOutReqItemStatusRow(
  raw: RawMmOutReqItemStatusRow,
): MmOutReqItemStatusRow {
  return {
    workOrderNo: s(raw.WorkOrderNo),
    prodPlanNo: s(raw.ProdPlanNo),
    workOrderSeq: n(raw.WorkOrderSeq),
    workOrderSerl: n(raw.WorkOrderSerl),
    assyItemName: s(raw.AssyItemName),
    assyItemNo: s(raw.AssyItemNo),
    orderQty: n(raw.OrderQty),
    itemName: s(raw.ItemName),
    itemNo: s(raw.ItemNo),
    itemSeq: n(raw.ItemSeq),
    qty: n(raw.Qty),
    progQty: n(raw.ProgQty),
    leftQty: n(raw.LeftQty),
    inQty: n(raw.InQty),
    notInQty: n(raw.NotInQty),
  };
}

export interface MmOutReqItemStatusTotals {
  orderQty: number;
  qty: number;
  progQty: number;
  leftQty: number;
  inQty: number;
  notInQty: number;
}

export function sumMmOutReqItemStatusRows(
  rows: MmOutReqItemStatusRow[],
): MmOutReqItemStatusTotals {
  return rows.reduce<MmOutReqItemStatusTotals>(
    (acc, r) => ({
      orderQty: acc.orderQty + (r.orderQty ?? 0),
      qty: acc.qty + (r.qty ?? 0),
      progQty: acc.progQty + (r.progQty ?? 0),
      leftQty: acc.leftQty + (r.leftQty ?? 0),
      inQty: acc.inQty + (r.inQty ?? 0),
      notInQty: acc.notInQty + (r.notInQty ?? 0),
    }),
    { orderQty: 0, qty: 0, progQty: 0, leftQty: 0, inQty: 0, notInQty: 0 },
  );
}
