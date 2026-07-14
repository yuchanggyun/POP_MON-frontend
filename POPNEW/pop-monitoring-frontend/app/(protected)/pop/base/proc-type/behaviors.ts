// 화면4 공정흐름유형등록 — 디테일(공정 항목) 코드헬프 라운드트립 + mtd12 IsLastProc 상호배제
// (스펙 §5 코드헬프 5·파라미터화 19998, §6 IsLastProc 단일선택, 화면3 behaviors 준거)
//
// 코드헬프 라운드트립 계약(Task 2 엔진): 그리드 코드헬프 셀(cellType 2)은 seqField에서 seq를 직접 읽는다.
// EditableGrid.onChange(seq) → applyDetailCellChange가 seq → (동반 seq 필드 + 이름 필드) 동시 기록으로 해석.
import type { LookupRow } from "../../_meta-crud/types";

export interface Lookups {
  procs: LookupRow[];
  workCenters: LookupRow[];
  factUnits: LookupRow[];
  movTypes: LookupRow[];
  timeUnits: LookupRow[];
}

/** 디테일 코드헬프 컬럼(dataField) → { 동반 seq 필드, 원본 codeHelpConst, 콤보 선택자 }.
 *  const 19998이 SMToProcMovTypeName(→movTypes)·TimeUnitName(→timeUnits) 두 컬럼에 공유되므로
 *  키잉은 codeHelpConst가 아닌 dataField 기준이어야 한다(스펙 §4.5, 화면4 신규). */
export const DETAIL_CODEHELP: Record<
  string,
  { seqField: string; codeHelpConst: number; pick: (lk: Lookups) => LookupRow[] }
> = {
  ProcName: { seqField: "ProcSeq", codeHelpConst: 2000136, pick: (lk) => lk.procs },
  WCName: { seqField: "WC", codeHelpConst: 60002, pick: (lk) => lk.workCenters },
  BizUnitName: { seqField: "BizUnit", codeHelpConst: 60001, pick: (lk) => lk.factUnits },
  SMToProcMovTypeName: { seqField: "SMToProcMovQty", codeHelpConst: 19998, pick: (lk) => lk.movTypes }, // 19998@6028
  TimeUnitName: { seqField: "TimeUnit", codeHelpConst: 19998, pick: (lk) => lk.timeUnits }, // 19998@6050
};

/** EditableGrid는 comboItems를 col.codeHelpConst로 키잉한다. const 19998이 두 컬럼에 공유되면 충돌하므로,
 *  Client가 디테일 컬럼의 codeHelpConst를 이 '합성 콤보키'로 치환하고 comboItems도 동일 키로 구성한다.
 *  → 같은 원본 const라도 컬럼별 서로 다른 리스트로 분기(엔진 무수정). 화면3는 컬럼별 const가 유일해 불필요했다. */
export const DETAIL_COMBO_KEY: Record<string, number> = {
  ProcName: 942000136,
  WCName: 940060002,
  BizUnitName: 940060001,
  SMToProcMovTypeName: 941999801, // 19998@6028 → movTypes
  TimeUnitName: 941999802, // 19998@6050 → timeUnits
};

export const procTypeBehaviors = {
  /** Init Lua 재현: 행은 더블클릭해야 편집 상태가 된다(신규행 제외). */
  requireDoubleClickToEdit: true,

  /** 디테일 코드헬프 셀 변경: onChange(seq) → 동반 seq 필드 + 이름 필드 동시 기록.
   *  비유일 name이 있어도 seq가 진실 → seqField 기준 왕복. 코드헬프 외 필드는 값 직접 기록
   *  (IsProcQC/IsLastProc/IsBNProc/IsCriticalPath '1'/'0', ProcNo/OverLapRate 등 숫자 텍스트). */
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
    return { ...data, [field]: value };
  },
};

/** mtd12(ChkProc Lua) 이식: IsLastProc는 ProcType당 단일선택.
 *  한 행을 '1'로 켜면 다른 전 행의 IsLastProc를 '0'으로 내려야 한다.
 *  updateCell은 단일행만 갱신하므로, Client가 이 목록의 각 key에 대해 IsLastProc='0'을 개별 적용한다
 *  (해당 행들은 실제로 1→0 변경이므로 U(dirty)로 승격되는 것이 정상). 해제('1'이 아님)는 무동작. */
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
