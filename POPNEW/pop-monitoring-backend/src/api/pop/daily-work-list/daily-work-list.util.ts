export const DAILY_WORK_LIST_PGM_SEQ = 2003614;

/**
 * READ-ONLY SP 화이트리스트.
 *
 * 원화면 PgmSeq 2003614 (POP 공정일정조회_evdm)의 조회 체인 2종(Tab1/Tab2) +
 * 조회조건 콤보 코드헬프 1종(FactUnit)만 등록.
 * 저장 체인 5종(evdm_SPDPOPDailyWorkSave/SubSave/WorkerCheck/WorkerSave/TimeUpdate)은
 * 브리프 H에서 helptext 실측으로 실쓰기(INSERT/UPDATE/DELETE) 확정 — 등재 금지.
 * (근거: .tmp/pop-web-batch1/briefs/pop-web-batch1-daily-work-list-brief.md §A/H)
 */
export const DAILY_WORK_LIST_SP_WHITELIST = {
  // 본조회(Tab1 "공정일정조회" → SSNew) — svc 2003127/MethodSeq7
  evdm_TPDPOPDailyWorkQuery: { serviceSeq: 2003127 },
  // 보조조회(Tab2 "공정작업단계조회" → SSNew2) — svc 2003127/MethodSeq15
  evdm_TPDPOPDailyWorkProdPlanQuery: { serviceSeq: 2003127 },
  // 콤보 — 생산사업장 코드헬프 (proc-type-work 모듈과 동일 SP, 본 모듈에 독립 등재)
  _SCACodeHelpFactUnit: { codeHelpSeq: 60001 },
} as const;

export type DailyWorkListWhitelistedSp =
  keyof typeof DAILY_WORK_LIST_SP_WHITELIST;

export function assertDailyWorkListSpWhitelisted(
  spName: string,
): asserts spName is DailyWorkListWhitelistedSp {
  if (!(spName in DAILY_WORK_LIST_SP_WHITELIST)) {
    throw new Error(`SP not whitelisted (read-only gate): ${spName}`);
  }
}

function escapeXml(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** K-System 표준 조회 봉투: <ROOT><DataBlock1>…</DataBlock1></ROOT> */
export function buildEnvelope(fields: Record<string, unknown>): string {
  const inner = Object.entries(fields)
    .map(([k, v]) => `<${k}>${escapeXml(v)}</${k}>`)
    .join('');
  return `<ROOT><DataBlock1>${inner}</DataBlock1></ROOT>`;
}

/* ------------------------------------------------------------------ */
/* 3-resultset 피벗 조립 (브리프 C: 컬럼정의/고정행/셀값)                    */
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
  ModelSeq: number;
  ProdPlanSeq: number;
  ModelName: string;
  SerialNo: string;
}

export interface RawCellRow {
  RowIDX: number | null;
  ColIDX: number | null;
  StatusValue: string | null;
}

export interface PivotColumn {
  colIdx: number;
  /** Title — '제N 공정흐름유형' 그룹 대표명 */
  groupTitle: string;
  titleSeq: number;
  /** Title2 — 하위 항목명(Tab1: 공정흐름유형/공정계획일자, Tab2: +공정/작업상태/작업공수) */
  subTitle: string;
  /** TitleSeq2(문자열 숫자로 옴, 브리프 C-1)를 number로 파싱 */
  subTitleSeq: number;
}

export interface PivotRow {
  rowIdx: number;
  modelSeq: number;
  prodPlanSeq: number;
  modelName: string;
  serialNo: string;
  /** colIdx(string) → 셀 값(StatusValue). Tab2는 CHAR(13) 개행 포함 가능(멀티라인, 브리프 E) */
  cells: Record<string, string>;
}

export interface PivotResult {
  columns: PivotColumn[];
  rows: PivotRow[];
}

/**
 * 3-resultset(컬럼정의/고정행/셀값) → 렌더 구조 조립.
 *
 * 브리프 H 결함1: FactUnit 필터가 resultset[1](고정행, #DynamicFixDataSet)에는
 * 적용되지 않아 항상 전체 행이 온다(SP 실제 동작, parity 기준 — 수정 대상 아님).
 * 조회결과 있음/없음 판정은 resultset[0]/[2]를 기준으로 해야 하므로, 여기서는
 * 셀이 하나도 매칭되지 않는 고정행(다른 FactUnit 소속 등)을 결과에서 제외한다.
 */
export function assembleDailyWorkListPivot(
  columnRows: RawColumnRow[],
  fixedRows: RawFixedRow[],
  cellRows: RawCellRow[],
): PivotResult {
  const columns: PivotColumn[] = columnRows
    .slice()
    .sort((a, b) => a.ColIDX - b.ColIDX)
    .map((c) => ({
      colIdx: c.ColIDX,
      groupTitle: c.Title,
      titleSeq: c.TitleSeq,
      subTitle: c.Title2,
      subTitleSeq: Number(c.TitleSeq2),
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

  const rows: PivotRow[] = fixedRows
    .slice()
    .sort((a, b) => a.RowIDX - b.RowIDX)
    // 브리프 H: FactUnit 미필터 고정행 중 셀이 없는(다른 사업장 소속) 행은 제외
    .filter((r) => cellsByRow.has(r.RowIDX))
    .map((r) => ({
      rowIdx: r.RowIDX,
      modelSeq: r.ModelSeq,
      prodPlanSeq: r.ProdPlanSeq,
      modelName: r.ModelName ?? '',
      serialNo: r.SerialNo ?? '',
      cells: cellsByRow.get(r.RowIDX) ?? {},
    }));

  return { columns, rows };
}
