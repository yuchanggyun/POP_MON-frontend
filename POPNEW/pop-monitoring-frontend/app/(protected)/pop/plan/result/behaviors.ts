import { LookupRow, ScreenColumn } from "../../_meta-crud/types";
export interface TemplateLookupRow extends LookupRow { itemClassSeq: number; }
export interface Lookups { factUnits: LookupRow[]; templates: TemplateLookupRow[]; procTypes: LookupRow[]; }
type Row = Record<string, unknown>;
const num = (v: unknown): number => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

/** 합성 행키 — PoPProcSerl이 SP 출력에 없어(DB 실 PK 미노출, recon §2) idx로 유일성 보장. */
export function withResultRowKey(rows: Row[]): Row[] {
  return rows.map((r, i) => ({
    ...r,
    _rowKey: `${num(r.ProdPlanSeq)}_${num(r.PoPProcSeq)}_${String(r.TemplatProcNo ?? '')}_${String(r.ProcTypeProcNo ?? '')}_${i}`,
  }));
}

/** MergeColumns(mtd3_exec4) 재현 — 인접 동일값 표시 blank(원본값 기준 비교, 표시 파생만 변경). */
export const MERGE_COLUMNS = ['ModelName', 'SerialNo', 'ItemNo', 'ItemName', 'TemplateName', 'ProcTypeName'] as const;
export function blankMergedDisplay(rows: Row[]): Row[] {
  let prev: Row | null = null;
  return rows.map((r) => {
    const out = { ...r };
    for (const c of MERGE_COLUMNS) {
      if (prev !== null && String(r[c] ?? '') === String(prev[c] ?? '')) out[c] = '';
    }
    prev = r; // ★blank 전 원본과 비교(blank된 out 아님)
    return out;
  });
}

/** 쓰기 POST 직전 내부(_접두) 필드 제거(화면9 선례). */
export function stripInternalFields(rows: Row[]): Row[] {
  return rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !k.startsWith('_'))));
}

/** AddDate 검증(화면9 동일 규칙 + 정수·상한 강제). null=유효, 문자열=오류. */
export function validateAddDateInput(v: number): string | null {
  if (!Number.isFinite(v) || v === 0) return '미룰 일수(AddDate)를 입력하세요 (0 제외)';
  if (!Number.isInteger(v)) return '정수 일수를 입력하세요';
  if (v < -60) return '-60일보다 과거로 미룰 수 없습니다';
  if (v > 365) return '365일을 초과할 수 없습니다';
  return null;
}

/** ★교정 핵심 — 체크행을 (PoPProcSeq,ProdPlanSeq) 계획단위로 dedupe 후 계약 5필드만 방출.
 *  NET-ZERO 프로브가 실증한 봉투와 문자 그대로 동일해야 한다 — MergeColumns blank된 표시값·Select·
 *  ISO 날짜 등 미검증 필드는 전부 배제한다(`{...r}` spread 금지).
 *  원본 화면10은 공정행 전행 제출로 반복 시프트 위험(recon §0-2) — 웹은 계획당 1행만 보낸다(DTO도 이중 방어). */
export function buildShiftAllPayload(checkedRows: Row[], addDate: number): { rows: Row[]; error: string | null } {
  if (checkedRows.length === 0) return { rows: [], error: null };
  const err = validateAddDateInput(addDate);
  if (err) return { rows: [], error: err };
  const seen = new Set<string>();
  const rows: Row[] = [];
  for (const r of checkedRows) {
    const poPProcSeq = num(r.PoPProcSeq);
    const prodPlanSeq = num(r.ProdPlanSeq);
    const key = `${poPProcSeq}|${prodPlanSeq}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ WorkingTag: '', CompanySeq: 1, PoPProcSeq: poPProcSeq, ProdPlanSeq: prodPlanSeq, AddDate: addDate });
  }
  return { rows, error: null };
}

/** 웹 신설 Select 체크 열(원본은 전행 제출 — 교정 포팅에서 명시적 선택으로, 결정 #4).
 *  ScreenColumn 필수 필드(col/title/hidden/codeHelpConst/maxLength/decLength)를 실물 스키마대로 채운다
 *  (브리프 초안의 `caption`은 실제 필드명이 아니다 — 실물은 `title`, 화면1 base-location.json 대조). */
export function withSelectColumn(cols: ScreenColumn[]): ScreenColumn[] {
  const selectCol: ScreenColumn = {
    col: 0,
    title: '선택',
    dataField: 'Select',
    cellType: 4,
    hidden: false,
    readOnly: false,
    codeHelpConst: 0,
    maxLength: 0,
    decLength: 0,
  };
  return [selectCol, ...cols];
}
