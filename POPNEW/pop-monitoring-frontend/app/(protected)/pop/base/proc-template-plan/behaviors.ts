// 화면6 공정템플릿계획 — 디테일 코드헬프(ProcLocName) + 그룹헤더 readOnly + 저장확인 배지
// (스펙 §5 코드헬프 2, §6 Lua 판정 3건). 화면5와 달리 마스터 코드헬프는 검색폼(비그리드)에서 처리.
import type { LookupRow } from "../../_meta-crud/types";

export interface Lookups {
  templates: LookupRow[]; // 2000141 (검색폼 + 마스터/디테일 그리드 표시)
  procLocs: LookupRow[]; // 2000140 (디테일 편집)
  factUnits: LookupRow[]; // 60001 (검색폼)
  models: LookupRow[]; // 2000084 (검색폼, _TDAUMinor MajorSeq=2001)
  itemClasses: LookupRow[]; // 18098 (검색폼, _TDAUMinor MajorSeq=2002)
}

/** 디테일 코드헬프: ProcLocName → seqField ProcLocSeq (화면1 재사용). */
export const DETAIL_CODEHELP: Record<
  string,
  { seqField: string; codeHelpConst: number; pick: (lk: Lookups) => LookupRow[] }
> = {
  ProcLocName: { seqField: "ProcLocSeq", codeHelpConst: 2000140, pick: (lk) => lk.procLocs },
};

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
    return hit ? { ...data, [m.seqField]: hit.seq, [field]: hit.name } : { ...data, [field]: String(value) };
  }
  return { ...data, [field]: value };
}

export const procTemplatePlanBehaviors = {
  requireDoubleClickToEdit: false, // 그리드 직접 편집(조회 결과에 수기입력) — Client가 편집모드를 즉시 부여

  /** 디테일 셀 변경: ProcLocName 코드헬프 왕복, WorkStrDay/EndDay/WorkerQty 직접 기록. */
  applyDetailCellChange(
    data: Record<string, unknown>,
    field: string,
    value: unknown,
    lk: Lookups,
  ): Record<string, unknown> {
    return applyCellChange(DETAIL_CODEHELP, data, field, value, lk);
  },
};

/** mtd3_exec4/mtd6_exec5 포팅: 그룹헤더(ProcTypeSeq='0') 행 key 목록 — 전컬럼 readOnly 대상. */
export function groupHeaderKeys(
  rows: { key: string; data: Record<string, unknown> }[],
): string[] {
  return rows
    .filter((r) => String(r.data.ProcTypeSeq ?? "").trim() === "0")
    .map((r) => r.key);
}
