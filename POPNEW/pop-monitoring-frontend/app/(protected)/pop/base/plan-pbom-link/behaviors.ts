import { LookupRow } from "../../_meta-crud/types";
export interface Lookups { templates: LookupRow[]; bizUnits: LookupRow[]; procTypeMaster: LookupRow[]; }

/** SSNew3 합성키(PK sans CompanySeq). 신규 빈행 ProcTypeSeq=0 충돌 우회. */
export function withRowKey(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  return rows.map((r) => ({ ...r, _rowKey: `${r.TemplateSeq}_${r.POPProcTypeSeq}_${r.ProcTypeSeq}` }));
}
/** SSNew2 그룹헤더(POPProcTypeSeq<=0) 행 키. */
export function groupHeaderKeys(rows: { key: string; data: Record<string, unknown> }[]): string[] {
  return rows.filter((r) => Number(r.data.POPProcTypeSeq ?? 0) <= 0).map((r) => r.key);
}
/** 부모(SSNew2 선택행)의 4키를 SSNew3 전행에 스탬프. */
export function stampItemKeys(
  rows: Record<string, unknown>[],
  parent: { CompanySeq: unknown; TemplateSeq: unknown; POPProcTypeSeq: unknown; POPProcTypeName: unknown },
): Record<string, unknown>[] {
  return rows.map((r) => ({ ...r, ...parent }));
}
/** ProcTypeName 코드헬프(seq=ProcTypeSeq) → ProcTypeSeq+ProcTypeName 동시 주입(2000167, _TPDProcType). */
export function applyDetailCellChange(
  data: Record<string, unknown>, field: string, value: unknown, procTypeMaster: LookupRow[],
): Record<string, unknown> {
  if (field === 'ProcTypeName') {
    const sel = procTypeMaster.find((d) => Number(d.seq) === Number(value));
    if (sel) return { ...data, ProcTypeSeq: sel.seq, ProcTypeName: sel.name };
  }
  return { ...data, [field]: value };
}
/** SSNew3 ProcTypeName 컬럼 seqField=ProcTypeSeq(코드헬프 curSeq). */
export const PROCTYPE_CODEHELP: Record<string, { seqField: string }> = {
  ProcTypeName: { seqField: 'ProcTypeSeq' },
};
