// 화면5 공정템플릿등록 — 마스터/디테일 코드헬프 라운드트립 + mtd12 IsLastProc 상호배제
// (스펙 §5 코드헬프 2, §6 Lua 판정: 포팅 필요 1건(mtd12), 나머지 9건은 엔진 흡수)
//
// 코드헬프 라운드트립 계약: 그리드 코드헬프 셀(cellType 2)은 seqField에서 seq를 직접 읽는다.
// EditableGrid.onChange(seq) → apply*CellChange가 seq → (동반 seq 필드 + 이름 필드) 동시 기록으로 해석.
// ⚠ 화면4와 달리 enrichDetailNames·DETAIL_COMBO_KEY 불요: 디테일 Query가 ProcTypeName을 조인 반환하고
//   const가 컬럼별 유일(2000084 마스터 / 2000139 디테일)이라 콤보키 충돌이 없다(스펙 §5).
import type { LookupRow } from "../../_meta-crud/types";

export interface Lookups {
  classes: LookupRow[]; // 2000084 품목중분류(_TDAUMinor MajorSeq=2002)
  procTypes: LookupRow[]; // 2000139 공정흐름(EVDM_TPDPOPProcType)
}

/** 마스터 코드헬프 컬럼 → { 동반 seq 필드, codeHelpConst, 콤보 선택자 }. ClassSeq는 PK+NOT NULL. */
export const MASTER_CODEHELP: Record<
  string,
  { seqField: string; codeHelpConst: number; pick: (lk: Lookups) => LookupRow[] }
> = {
  ClassName: { seqField: "ClassSeq", codeHelpConst: 2000084, pick: (lk) => lk.classes },
};

/** 디테일 코드헬프 컬럼 → 동일 계약. ProcTypeSeq는 화면4 마스터 참조(교차화면). */
export const DETAIL_CODEHELP: Record<
  string,
  { seqField: string; codeHelpConst: number; pick: (lk: Lookups) => LookupRow[] }
> = {
  ProcTypeName: { seqField: "ProcTypeSeq", codeHelpConst: 2000139, pick: (lk) => lk.procTypes },
};

/** 코드헬프 맵 기준 셀 변경 해석: 히트하면 (seqField, 이름) 동시 기록, 아니면 값 직접 기록. */
function applyCellChange(
  map: Record<string, { seqField: string; pick: (lk: Lookups) => LookupRow[] }>,
  data: Record<string, unknown>,
  field: string,
  value: unknown,
  lk: Lookups,
): Record<string, unknown> {
  const m = map[field];
  if (m) {
    const hit = m.pick(lk).find((it) => String(it.seq) === String(value));
    return hit
      ? { ...data, [m.seqField]: hit.seq, [field]: hit.name }
      : { ...data, [field]: String(value) };
  }
  return { ...data, [field]: value };
}

export const procTemplateBehaviors = {
  /** Init Lua(mtd15) 재현: 행은 더블클릭해야 편집 상태가 된다(신규행 제외). */
  requireDoubleClickToEdit: true,

  /** 마스터 셀 변경: ClassName 코드헬프 왕복(ClassSeq 동반 기록), TemplateName/Remark는 직접 기록. */
  applyMasterCellChange(
    data: Record<string, unknown>,
    field: string,
    value: unknown,
    lk: Lookups,
  ): Record<string, unknown> {
    return applyCellChange(MASTER_CODEHELP, data, field, value, lk);
  },

  /** 디테일 셀 변경: ProcTypeName 코드헬프 왕복(ProcTypeSeq 동반 기록),
   *  ProcNo/ToProcNo(숫자)·IsLastProc('1'/'0')는 직접 기록. */
  applyDetailCellChange(
    data: Record<string, unknown>,
    field: string,
    value: unknown,
    lk: Lookups,
  ): Record<string, unknown> {
    return applyCellChange(DETAIL_CODEHELP, data, field, value, lk);
  },
};

/** mtd12(ChkProc Lua) 이식 — 화면4 동일 로직: IsLastProc는 템플릿당 단일선택.
 *  한 행을 '1'로 켜면 다른 전 행의 IsLastProc를 '0'으로 내려야 한다(updateCell은 단일행만 갱신하므로
 *  Client가 이 목록의 각 key에 '0'을 개별 적용 — 해당 행은 실제 1→0 변경이라 U(dirty) 승격이 정상).
 *  해제('1'이 아님)는 무동작.
 *  ⚠ 서버측 IsLastProc-max 강제는 ItemCheck에서 주석(비활성)이라 이 클라이언트 로직만이 UX 보조다(recon §8-3). */
export function lastProcKeysToClear(
  rows: { key: string; data: Record<string, unknown> }[],
  changedKey: string,
  value: unknown,
): string[] {
  if (String(value) !== "1") return [];
  return rows
    .filter(
      (r) => r.key !== changedKey && String(r.data.IsLastProc ?? "").trim() === "1",
    )
    .map((r) => r.key);
}
