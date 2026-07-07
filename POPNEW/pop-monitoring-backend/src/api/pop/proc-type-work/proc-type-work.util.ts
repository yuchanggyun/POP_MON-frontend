import { escapeXml } from 'src/common/utils/xml.util';

/**
 * READ-ONLY SP 화이트리스트.
 *
 * 원화면 PgmSeq 2003669 (FrmPDPOPProcTypeWorkView_evdm)의 조회 체인 1종 +
 * 조회조건 코드헬프 3종만 등록.
 * 2026-07-07 .206:14233/evdm 소스 전수검사(INSERT 9·UPDATE 1 전부 #임시테이블) 통과분.
 * (설계: docs/superpowers/specs/2026-07-07-pop-proctype-work-summary-web-design.md §2.2)
 */
export const PROC_TYPE_WORK_SP_WHITELIST = {
  // 조회 본체 — svc 2003127/29 '공정흐름별작업월공수조회' (표준 봉투 시그니처)
  evdm_TPDPOPDailyWorkMonthlyProcTypeQuery: { serviceSeq: 2003127 },
  // 코드헬프 — 생산사업장(60001) / 사양구조(2000165) / 기종(2000166)
  _SCACodeHelpFactUnit: { codeHelpSeq: 60001 },
  EVDM_SCACodeHelpFactSpecM: { codeHelpSeq: 2000165 },
  EVDM_SCACodeHelpFactModelSerialNo: { codeHelpSeq: 2000166 },
} as const;

export type ProcTypeWorkWhitelistedSp =
  keyof typeof PROC_TYPE_WORK_SP_WHITELIST;

export const PROC_TYPE_WORK_PGM_SEQ = 2003669;
/** 원화면 기본 선택 사업장: 특장(FE)=3 — SP 소스 말미 개발자 테스트 exec 실측 */
export const PROC_TYPE_WORK_DEFAULT_FACT_UNIT = 3;

export function assertProcTypeWorkSpWhitelisted(
  spName: string,
): asserts spName is ProcTypeWorkWhitelistedSp {
  if (!(spName in PROC_TYPE_WORK_SP_WHITELIST)) {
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

/* ------------------------------------------------------------------ */
/* summary 3결과셋 → 렌더 구조 조립 (SP §1.3: 컬럼정의/고정행/셀매핑)      */
/* ------------------------------------------------------------------ */

export interface RawColumnRow {
  ColIDX: number;
  Title: string;
  TitleSeq: number;
  Title2: string;
  TitleSeq2: string | number;
}

export interface RawFixedRow {
  RowIDX: number;
  ProdPlanSeq: number;
  ModelSeq: number;
  SerialNo: string;
  ModelName: string;
  ProdPlanNo: string;
  TotWorkTime: string;
}

export interface RawCellRow {
  RowIDX: number | null;
  ColIDX: number | null;
  StatusValue: string | null;
}

export interface SummaryColumn {
  colIdx: number;
  groupTitle: string;
  titleSeq: number;
  subTitle: string;
  /** type=공정흐름유형/표준공수, hours=작업공수 (TitleSeq2 0|1) */
  kind: 'type' | 'hours';
}

export interface SummaryRow {
  rowIdx: number;
  prodPlanSeq: number;
  modelSeq: number;
  modelName: string;
  serialNo: string;
  prodPlanNo: string;
  totWorkTime: string;
  /** colIdx → 셀값. (RowIDX,ColIDX) 중복은 last-wins (ERP XML→grid 순차 대입 동작) */
  cells: Record<string, string>;
}

export interface SummaryResult {
  columns: SummaryColumn[];
  rows: SummaryRow[];
}

export function assembleSummary(
  columnRows: RawColumnRow[],
  fixedRows: RawFixedRow[],
  cellRows: RawCellRow[],
): SummaryResult {
  const columns: SummaryColumn[] = columnRows
    .slice()
    .sort((a, b) => a.ColIDX - b.ColIDX)
    .map((c) => ({
      colIdx: c.ColIDX,
      groupTitle: c.Title,
      titleSeq: c.TitleSeq,
      subTitle: c.Title2,
      kind: String(c.TitleSeq2) === '1' ? 'hours' : 'type',
    }));

  const cellsByRow = new Map<number, Record<string, string>>();
  for (const cell of cellRows) {
    if (cell.RowIDX == null || cell.ColIDX == null) continue;
    let rowCells = cellsByRow.get(cell.RowIDX);
    if (!rowCells) {
      rowCells = {};
      cellsByRow.set(cell.RowIDX, rowCells);
    }
    rowCells[String(cell.ColIDX)] = cell.StatusValue ?? '';
  }

  const rows: SummaryRow[] = fixedRows
    .slice()
    .sort((a, b) => a.RowIDX - b.RowIDX)
    .map((r) => ({
      rowIdx: r.RowIDX,
      prodPlanSeq: r.ProdPlanSeq,
      modelSeq: r.ModelSeq,
      modelName: r.ModelName ?? '',
      serialNo: r.SerialNo ?? '',
      prodPlanNo: r.ProdPlanNo ?? '',
      totWorkTime: r.TotWorkTime ?? '',
      cells: cellsByRow.get(r.RowIDX) ?? {},
    }));

  return { columns, rows };
}
