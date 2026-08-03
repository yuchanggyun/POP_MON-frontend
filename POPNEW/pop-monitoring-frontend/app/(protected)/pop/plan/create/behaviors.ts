import { LookupRow } from "../../_meta-crud/types";
export interface TemplateLookupRow extends LookupRow { itemClassSeq: number; }
export interface Lookups {
  factUnits: LookupRow[]; templates: TemplateLookupRow[]; itemClasses: LookupRow[];
  procLocations: LookupRow[]; models: LookupRow[];
}
type Row = Record<string, unknown>;
const num = (v: unknown): number => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const DATE8 = /^\d{8}$/;

/** 마스터 행 상태 — 이원 드릴 분기(mtd7_exec2)·U/A 모드·음영/잠금의 단일 판정. */
export function isExistingPlan(row: Row): boolean { return num(row.PoPProcSeq) > 0; }
/** SSNew2 그룹헤더(공정흐름명 표시행) — 편집·저장·일정변경 대상 금지(mtd6_exec5/mtd7_exec6). */
export function isGroupHeader(row: Row): boolean { return num(row.ProcTypeSeq) <= 0; }

/** SSNew2 합성키: 저장행=PK3키 / 미리보기행(PoPProcSeq 미채번)=P_ 프리픽스+구조키+idx(화면6 교훈 — 고정값 키 금지). */
export function withDetailRowKey(rows: Row[]): Row[] {
  return rows.map((r, i) => ({
    ...r,
    _rowKey: num(r.PoPProcSeq) > 0
      ? `${num(r.PoPProcSeq)}_${num(r.PoPProcSerl)}_${num(r.ProdPlanSeq)}`
      : `P_${String(r.TemplatProcNo ?? '')}_${String(r.ProcTypeProcNo ?? '')}_${i}`,
  }));
}
export function groupHeaderKeys(rows: { key: string; data: Row }[]): string[] {
  return rows.filter((r) => isGroupHeader(r.data)).map((r) => r.key);
}

/** 개별저장 페이로드 — 계획 단위 all-or-nothing(mtd5_exec3) + 마스터 5필드 colfill(mtd5_exec2). 헤더 제외. */
export function buildSavePlanPayload(detailRows: Row[], masterRow: Row): Row[] {
  const tag = isExistingPlan(masterRow) ? 'U' : 'A';
  return detailRows.filter((r) => !isGroupHeader(r)).map((r) => ({
    ...r,
    WorkingTag: tag,
    PoPProcSeq: tag === 'A' ? 0 : num(r.PoPProcSeq),
    ProdPlanSeq: num(masterRow.ProdPlanSeq),
    ItemClassSeq: num(masterRow.ItemClassSeq),
    ModelSeq: num(masterRow.ModelSeq),
    SerialNo: masterRow.SerialNo ?? '',
    TemplateSeq: num(masterRow.TemplateSeq),
  }));
}

/** 일괄저장 페이로드 — 기존계획 행은 제외하고 건수 보고(UI 안내용, 결정 #3: U-무시의 명시화). */
export function buildBatchPayload(checkedMasterRows: Row[]): { rows: Row[]; skippedExisting: number } {
  const rows = checkedMasterRows.filter((r) => !isExistingPlan(r));
  return { rows, skippedExisting: checkedMasterRows.length - rows.length };
}

/** 개별일정변경 페이로드 — 검색폼/마스터 컨텍스트 colfill(mtd18_exec3). 헤더 제외(백엔드도 400 이중 방어). */
export function buildShiftProcPayload(checkedDetailRows: Row[], prodPlanSeq: number, addDate: number): Row[] {
  return checkedDetailRows.filter((r) => !isGroupHeader(r)).map((r) => ({
    ...r, ProdPlanSeq: prodPlanSeq, AddDate: addDate,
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

/** 신규 행 미리보기 게이트 — 템플릿·시작일 둘 다 충족 시 drillPreview 자동 호출(웹 자체 배선, 결정 #2). */
export function previewReady(draft: { TemplateSeq: unknown; ProcSrtDate: unknown }): boolean {
  return num(draft.TemplateSeq) > 0 && DATE8.test(String(draft.ProcSrtDate ?? ''));
}

/** 기존계획 마스터 행 잠금 컬럼(mtd3_exec4·mtd6_exec6) — EditableGrid isCellLocked 소비. */
export const LOCKED_ON_EXISTING = new Set(['TemplateName', 'ProcSrtDate']);
/** 코드헬프 seqField 링크: 마스터 TemplateName(2000141, param=ItemClassSeq는 Client가 필터), 디테일 ProcLocName(2000140). */
export const CODEHELP_MAP: Record<string, { seqField: string }> = {
  TemplateName: { seqField: 'TemplateSeq' },
  ProcLocName: { seqField: 'ProcLocSeq' },
};
