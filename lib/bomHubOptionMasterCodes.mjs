// 화면10 BOMHub_사양옵션마스터 입력_EVDM (2003488) — 순수 상수·순수함수 (클라/서버 공용)
//
// ★ DB·네트워크 코드 금지. 그리드 정의는 운영 `_TCAPgmSheets`(PgmSeq=2003488) 원문 실측.
// 근거: docs/bomhub-basic-web/probes/screen_2003488_2003489_2003490.md

export const PGM_SEQ = 2003488;

/** 원본 그리드 시트 (ControlSeq) */
export const SHEETS = Object.freeze({
  spec: 161,       // DataBlock1 — 사양구조 마스터 (m1)
  structure: 967,  // DataBlock3 — 사양구조 상세   (SS1)
  option: 973,     // DataBlock5 — 옵션마스터      (SS2)  ⚠ SP 는 DataBlock3 을 읽는다
});

export const SPEC_FIELDS = Object.freeze(['BizUnit', 'SpecSeq']);
export const STRUCTURE_FIELDS = Object.freeze(['BizUnit', 'SpecSeq']);
/** ⚠ BizUnit 이 없다 — SpecSeq + SpecSerl 로만 건다(SP 원문 OPENXML 실측). */
export const OPTION_FIELDS = Object.freeze(['SpecSeq', 'SpecSerl']);

/** SS1 사양구조 상세 — 시트 967 / 12열 (표시 7 · HID 5) */
export const STRUCTURE_COLUMNS = Object.freeze([
  { field: 'SpecSeq', title: '사양내부순번', hidden: true },
  { field: 'SpecSerl', title: '사양세부내부순번', hidden: true },
  { field: 'SpecGroupSerl', title: '사양그룹내부순번', hidden: true },
  { field: 'SpecGroupName', title: '사양그룹명' },
  { field: 'ControlNo', title: '컨트롤번호' },
  { field: 'ManageCode', title: '관리그룹내부순번', hidden: true },
  { field: 'ManageCodeName', title: '관리그룹명' },
  { field: 'SpecDetailName', title: '사양세부명칭' },
  { field: 'SpecDetailNameK', title: '사양세부한글' },
  { field: 'ProcSeq', title: '공정내부코드', hidden: true },
  { field: 'ProcName', title: '공정명' },
  { field: 'OnlyDesign', title: '설계전용', type: 'flag' },
]);

/** SS2 옵션마스터 — 시트 973 / 6열 (표시 2 · HID 4) */
export const OPTION_COLUMNS = Object.freeze([
  { field: 'BizUnit', title: '사업부문', hidden: true },
  { field: 'SpecSeq', title: '사양내부코드', hidden: true },
  { field: 'SpecSerl', title: '사양내부순번', hidden: true },
  { field: 'OptionSeq', title: '옵션내부코드', hidden: true },
  { field: 'OptionName', title: '옵션명' },
  { field: 'OptionDesc', title: '옵션설명' },
]);

export const QUERY_TIMEOUT_MS = 60_000;

export function trimFlag(v) { return String(v ?? '').trim(); }
export function visibleColumns(cols, showKeys) { return cols.filter((c) => showKeys || !c.hidden); }
