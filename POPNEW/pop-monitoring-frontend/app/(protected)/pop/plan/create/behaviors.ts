import { LookupRow, ScreenColumn } from "../../_meta-crud/types";
export interface TemplateLookupRow extends LookupRow { itemClassSeq: number; }
export interface Lookups {
  factUnits: LookupRow[]; templates: TemplateLookupRow[]; itemClasses: LookupRow[];
  procLocations: LookupRow[]; models: LookupRow[];
}
type Row = Record<string, unknown>;
const num = (v: unknown): number => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const str = (v: unknown): string => (v === null || v === undefined ? '' : String(v));
const DATE8 = /^\d{8}$/;

/** 마스터 행 상태 — 이원 드릴 분기(mtd7_exec2)·U/A 모드·음영/잠금의 단일 판정. */
export function isExistingPlan(row: Row): boolean { return num(row.PoPProcSeq) > 0; }
/** SSNew2 그룹헤더(공정흐름명 표시행) — 편집·저장·일정변경 대상 금지(mtd6_exec5/mtd7_exec6). */
export function isGroupHeader(row: Row): boolean { return num(row.ProcTypeSeq) <= 0; }

/** SSNew2 합성키: 저장행=PK3키+idx / 미리보기행(PoPProcSeq 미채번)=P_ 프리픽스+구조키+idx(화면6 교훈 —
 *  고정값 키 금지). 저장행에도 idx suffix를 붙여 그룹헤더 등과의 우발적 키 충돌을 원천 차단(M-신규1). */
export function withDetailRowKey(rows: Row[]): Row[] {
  return rows.map((r, i) => ({
    ...r,
    _rowKey: num(r.PoPProcSeq) > 0
      ? `${num(r.PoPProcSeq)}_${num(r.PoPProcSerl)}_${num(r.ProdPlanSeq)}_${i}`
      : `P_${String(r.TemplatProcNo ?? '')}_${String(r.ProcTypeProcNo ?? '')}_${i}`,
  }));
}

/** 드릴 시점 마스터 컨텍스트 스탬프(Critical-1) — 마스터 A를 더블클릭해 드릴한 뒤 마스터 B를 단일클릭(선택만
 *  변경)하고 저장하면, 봉투 정합만으로는 잡히지 않는 채로 A의 공정행이 B(ProdPlanSeq)로 INSERT되는 결함을
 *  차단한다. 드릴 시점(더블클릭/자동 미리보기 호출 시점)의 마스터 컨텍스트를 각 상세행에 즉시 고정하고,
 *  이후 저장/일정변경 페이로드는 오직 이 스탬프만 참조한다(masterSel 재조회 금지 — 원본 mtd6_exec4
 *  "더블클릭 시점 스탬프" 충실 재현, 화면8 stampItemKeys 선례와 동일 사상).
 *  N2 리뷰 정정: ProdPlanSeq만 항상 마스터 값으로 강제한다(계획 소속을 고정하는 핵심 필드). TemplateSeq/
 *  ItemClassSeq/ModelSeq/SerialNo는 원본(mtd18: ProdPlanSeq·AddDate만 colfill) 대비 스탬프가 과하게
 *  넓어지지 않도록, 행 자신에 이미 값이 있으면 그 값을 우선하고 없을 때만 마스터 값으로 채운다(드릴 직후
 *  행엔 원래 이 필드가 없거나 마스터와 동일 값이므로 savePlan 경로의 의미는 그대로 유지된다). */
export function stampMasterContext(rows: Row[], masterRow: Row): Row[] {
  return rows.map((r) => ({
    ...r,
    ProdPlanSeq: num(masterRow.ProdPlanSeq),
    ItemClassSeq: num(r.ItemClassSeq) || num(masterRow.ItemClassSeq),
    ModelSeq: num(r.ModelSeq) || num(masterRow.ModelSeq),
    SerialNo: str(r.SerialNo) || str(masterRow.SerialNo),
    TemplateSeq: num(r.TemplateSeq) || num(masterRow.TemplateSeq),
    _drillMasterKey: String(masterRow.ProdPlanSeq),
    _drillIsExisting: isExistingPlan(masterRow),
  }));
}

/** 쓰기 POST 직전 프론트 내부 전용 필드(`_`로 시작 — `_rowKey`/`_drillMasterKey`/`_drillIsExisting` 등) 제거(N1).
 *  서버 `_SCAOpenXmlToTemp`가 여분 필드를 무시해 무해하더라도, 전송 계약을 프론트 내부 상태와 명확히
 *  분리한다. Client.tsx의 postSavePlan/postWrite(모든 쓰기 호출의 단일 choke point)에서 호출한다. */
export function stripInternalFields(rows: Row[]): Row[] {
  return rows.map((r) => {
    const out: Row = {};
    for (const [k, v] of Object.entries(r)) {
      if (!k.startsWith('_')) out[k] = v;
    }
    return out;
  });
}
export function groupHeaderKeys(rows: { key: string; data: Row }[]): string[] {
  return rows.filter((r) => isGroupHeader(r.data)).map((r) => r.key);
}

/** 개별저장 페이로드 — 계획 단위 all-or-nothing(mtd5_exec3) + 드릴 시점 스탬프 colfill(mtd5_exec2,
 *  Critical-1). masterRow를 다시 참조하지 않는다 — 각 행에 stampMasterContext가 이미 박아둔 5필드를
 *  그대로 쓴다(선택-드릴 불일치 차단). tag는 첫 행의 _drillIsExisting 기준(드릴 시점에 전행 동일 스탬프). */
export function buildSavePlanPayload(detailRows: Row[]): Row[] {
  const proc = detailRows.filter((r) => !isGroupHeader(r));
  if (proc.length === 0) return [];
  const tag = proc[0]._drillIsExisting ? 'U' : 'A';
  return proc.map((r) => ({
    ...r,
    WorkingTag: tag,
    PoPProcSeq: tag === 'A' ? 0 : num(r.PoPProcSeq),
    ProdPlanSeq: num(r.ProdPlanSeq),
    ItemClassSeq: num(r.ItemClassSeq),
    ModelSeq: num(r.ModelSeq),
    SerialNo: r.SerialNo ?? '',
    TemplateSeq: num(r.TemplateSeq),
  }));
}

/** 일괄저장 페이로드 — 기존계획 행은 제외하고 건수 보고(UI 안내용, 결정 #3: U-무시의 명시화). */
export function buildBatchPayload(checkedMasterRows: Row[]): { rows: Row[]; skippedExisting: number } {
  const rows = checkedMasterRows.filter((r) => !isExistingPlan(r));
  return { rows, skippedExisting: checkedMasterRows.length - rows.length };
}

/** 개별일정변경 페이로드 — 드릴 시점 스탬프 colfill(mtd18_exec3, Critical-1). ProdPlanSeq는 행에 이미
 *  stampMasterContext로 박혀 있으므로 별도 파라미터로 받지 않는다(선택-드릴 불일치 차단). 헤더 제외(백엔드도
 *  400 이중 방어). */
export function buildShiftProcPayload(checkedDetailRows: Row[], addDate: number): Row[] {
  return checkedDetailRows.filter((r) => !isGroupHeader(r)).map((r) => ({
    ...r, AddDate: addDate,
  }));
}

/** Select 체크 연쇄(mtd17_exec1): 체크 지점부터 이후 공정행 전부 체크(헤더 제외). */
export function cascadeCheckKeys(rows: { key: string; data: Row }[], fromKey: string): string[] {
  const start = rows.findIndex((r) => r.key === fromKey);
  if (start < 0) return [];
  return rows.slice(start).filter((r) => !isGroupHeader(r.data)).map((r) => r.key);
}

/** AddDate 입력 검증(mtd16_exec2/mtd18_exec1 + 결정 #3 하한 명시). null=유효, 문자열=오류 메시지. */
export function validateAddDateInput(v: number): string | null {
  if (!Number.isFinite(v) || v === 0) return '미룰 일수(AddDate)를 입력하세요 (0 제외)';
  if (v < -60) return '-60일보다 과거로 미룰 수 없습니다';
  return null;
}

/** 일괄일정변경 페이로드 — 행별 AddDate 우선, 없으면 전역값. 유효 AddDate 없는 행은 오류로 수집.
 *  (T6 리뷰 픽스: 전역값만 선검증하면 행별 입력 경로가 봉쇄된다 — 행별 유효값 기준으로 검증) */
export function buildShiftAllPayload(
  checkedMasterRows: Row[], globalAddDate: number,
): { rows: Row[]; error: string | null } {
  if (checkedMasterRows.length === 0) return { rows: [], error: null };
  const rows: Row[] = [];
  for (const r of checkedMasterRows) {
    const eff = num(r.AddDate) !== 0 ? num(r.AddDate) : globalAddDate;
    const err = validateAddDateInput(eff);
    if (err) return { rows: [], error: err };
    rows.push({ ...r, AddDate: eff });
  }
  return { rows, error: null };
}

/** SSNew2 SrtDate/EndDate 편집 가능화(Critical-2) — 원본 cellType 6(일시)은 엔진 EditableGrid가 항상
 *  표시전용으로 강제하므로, 마스터 ProcSrtDate 오버라이드(Client.tsx 76-80행)와 동일 패턴으로 텍스트
 *  편집형(0)으로 로컬 오버라이드한다(YYYYMMDD 직접입력). 엔진(EditableGrid) 자체는 무변경 — config
 *  파생 컬럼만 오버라이드. */
export const EDITABLE_DETAIL_DATE_FIELDS = new Set(['SrtDate', 'EndDate']);
export function withEditableDetailDates(cols: ScreenColumn[]): ScreenColumn[] {
  return cols.map((c) => (EDITABLE_DETAIL_DATE_FIELDS.has(c.dataField) ? { ...c, cellType: 0 } : c));
}

/** 신규 행 미리보기 게이트 — 템플릿·시작일 둘 다 충족 시 drillPreview 자동 호출(웹 자체 배선, 결정 #2). */
export function previewReady(draft: { TemplateSeq: unknown; ProcSrtDate: unknown }): boolean {
  return num(draft.TemplateSeq) > 0 && DATE8.test(String(draft.ProcSrtDate ?? ''));
}

/** 기존계획 마스터 행 잠금 컬럼(mtd3_exec4·mtd6_exec6) — EditableGrid isCellLocked 소비. */
export const LOCKED_ON_EXISTING = new Set(['TemplateName', 'ProcSrtDate']);

/** 마스터(생산계획) 행 표시 — 저장된 계획(PoPProcSeq>0)만 info 톤 배경 + '저장됨' 배지(요청 2026-09-03). */
export function masterRowClass(row: Row): string { return isExistingPlan(row) ? 'pmx-row-saved' : ''; }
export function masterRowBadge(row: Row): { label: string; cls: string } | null {
  return isExistingPlan(row) ? { label: '저장됨', cls: 'pmx-chip pmx-chip-info' } : null;
}
/** 상세(공정계획) 행 — 최초작업일시(MinWT)가 입력된 행 = 실적이 시작된 공정. 그룹헤더는 제외. */
export function hasWorkStarted(row: Row): boolean {
  return !isGroupHeader(row) && String(row.MinWT ?? '').trim() !== '';
}
export function detailRowClass(row: Row): string { return hasWorkStarted(row) ? 'pmx-row-worked' : ''; }
export function detailRowBadge(row: Row): { label: string; cls: string } | null {
  return hasWorkStarted(row) ? { label: '작업시작', cls: 'pmx-chip pmx-chip-mod' } : null;
}
/** 코드헬프 seqField 링크: 마스터 TemplateName(2000141, param=ItemClassSeq는 Client가 필터), 디테일 ProcLocName(2000140). */
export const CODEHELP_MAP: Record<string, { seqField: string }> = {
  TemplateName: { seqField: 'TemplateSeq' },
  ProcLocName: { seqField: 'ProcLocSeq' },
};
