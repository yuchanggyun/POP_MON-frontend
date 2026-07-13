// 화면3 공정명등록 — 디테일(공정별 생산로케이션) 코드헬프 라운드트립 (스펙 §6, 화면2 behaviors 준거)
// Lua 판정:
// - Init(더블클릭 편집 진입): 라이브, 이식 (requireDoubleClickToEdit)
// - 디테일 코드헬프 2종: 생산로케이션(2000140)/공정흐름(2000139)
//
// 코드헬프 라운드트립 계약: 그리드 코드헬프 셀(cellType 2)은 seqField에서 seq를 직접 읽는다(Task 2 엔진).
// EditableGrid.onChange(seq) → applyDetailCellChange가 seq → (동반 seq 필드 + 이름 필드) 동시 기록으로 해석한다.
import type { LookupRow } from "../../_meta-crud/types";

export interface Lookups {
  locations: LookupRow[];
  procTypes: LookupRow[];
}

/** 디테일 코드헬프 컬럼 → { 동반 seq 필드, 콤보 codeHelpConst, 콤보 선택자 } */
export const DETAIL_CODEHELP: Record<
  string,
  { seqField: string; codeHelpConst: number; pick: (lk: Lookups) => LookupRow[] }
> = {
  ProcLocName: { seqField: "ProcLocSeq", codeHelpConst: 2000140, pick: (lk) => lk.locations },
  ProcTypeName: { seqField: "ProcTypeSeq", codeHelpConst: 2000139, pick: (lk) => lk.procTypes },
};

export const baseProcessBehaviors = {
  /** Init Lua 재현: 행은 더블클릭해야 편집 상태가 된다 (신규행 제외). */
  requireDoubleClickToEdit: true,

  /** 디테일 코드헬프 셀 변경: onChange(seq) → 동반 seq 필드 + 이름 필드 동시 기록.
   *  비유일 name이 있어도 seq가 진실 → seqField 기준 왕복. 코드헬프 외 필드는 값 직접 기록. */
  applyDetailCellChange(
    data: Record<string, unknown>,
    field: string,
    value: unknown,
    lk: Lookups,
  ): Record<string, unknown> {
    const map = DETAIL_CODEHELP[field];
    if (map) {
      const hit = map.pick(lk).find((it) => String(it.seq) === String(value));
      return hit
        ? { ...data, [map.seqField]: hit.seq, [field]: hit.name }
        : { ...data, [field]: String(value) };
    }
    return { ...data, [field]: value }; // IsDefault('1'/'0') 등 직접 기록
  },
};
