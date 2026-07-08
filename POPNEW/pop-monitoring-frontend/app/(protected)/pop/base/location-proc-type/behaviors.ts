// 화면2 생산로케이션작업공정 — Lua 수동 포팅 (스펙 §6)
// Lua 판정:
// - Init(mtd15, 57자): 더블클릭 편집 진입 (라이브, 이식)
// - ChkProc(mtd12, 247자): SS2 잔재 — 현 화면에 SS2 없음 (사문화, 미이식)
//
// 코드헬프 라운드트립 계약: 그리드 코드헬프 셀(cellType 2)은 seqField에서 seq를 직접 읽는다(Task 2 엔진).
// EditableGrid.onChange(seq) → applyCellChange가 seq → (동반 seq 필드 + 이름 필드) 동시 기록으로 해석한다.
import type { LookupRow } from "../../_meta-crud/types";

export interface Lookups {
  procs: LookupRow[];
  locations: LookupRow[];
  bizUnits: LookupRow[];
}

/** 코드헬프 컬럼 → { 동반 seq 필드, 콤보 codeHelpConst, 콤보 선택자 } */
export const CODEHELP_MAP: Record<
  string,
  { seqField: string; codeHelpConst: number; pick: (lk: Lookups) => LookupRow[] }
> = {
  ProcName: { seqField: "ProcSeq", codeHelpConst: 2000136, pick: (lk) => lk.procs },
  ProcLocName: { seqField: "ProcLocSeq", codeHelpConst: 2000140, pick: (lk) => lk.locations },
};

export const locationProcTypeBehaviors = {
  /** Init Lua 재현: 행은 더블클릭해야 편집 상태가 된다 (신규행 제외). */
  requireDoubleClickToEdit: true,

  /** 코드헬프 셀 변경: onChange(seq) → 동반 seq 필드 + 이름 필드 동시 기록.
   *  비유일 name('기타')이 있어도 seq가 진실 → seqField 기준 왕복. 코드헬프 외 필드는 값 직접 기록. */
  applyCellChange(
    data: Record<string, unknown>,
    field: string,
    value: unknown,
    lk: Lookups,
  ): Record<string, unknown> {
    const map = CODEHELP_MAP[field];
    if (map) {
      const hit = map.pick(lk).find((it) => String(it.seq) === String(value));
      return hit
        ? { ...data, [map.seqField]: hit.seq, [field]: hit.name }
        : { ...data, [field]: String(value) };
    }
    return { ...data, [field]: value }; // IsDefault('1'/'0') 등 직접 기록
  },
};
