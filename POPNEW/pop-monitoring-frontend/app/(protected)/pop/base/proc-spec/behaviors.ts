import { LookupRow } from "../../_meta-crud/types";

export interface SpecDetail { SpecSerl: number; ControlNo: string; SpecDetailName: string; SpecDetailNameK: string; }
export interface Lookups { templates: LookupRow[]; bizUnits: LookupRow[]; }

/** SSNew3 합성 유니크 키(신규 빈행 SpecSerl=0 충돌 우회 — trap#2). */
export function withRowKey(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  return rows.map((r) => ({
    ...r,
    _rowKey: `${r.TemplateSeq}_${r.ProcTypeSeq}_${r.SpecSeq}_${r.SpecSerl}`,
  }));
}

/** SSNew2 그룹헤더(ProcTypeSeq='0' 재귀트리 루트) 행 키 — readOnly 처리용. */
export function groupHeaderKeys(rows: { key: string; data: Record<string, unknown> }[]): string[] {
  return rows.filter((r) => Number(r.data.ProcTypeSeq ?? 0) <= 0).map((r) => r.key);
}

/** 부모(SSNew ActiveRow)의 SpecSeq/BizUnit을 SSNew2 전 행에 스탬프(SP가 빈값 반환). [mtd13_exec5] */
export function stampProcTypeKeys(
  rows: Record<string, unknown>[], parent: { SpecSeq: unknown; BizUnit: unknown },
): Record<string, unknown>[] {
  return rows.map((r) => ({ ...r, SpecSeq: parent.SpecSeq, BizUnit: parent.BizUnit }));
}

/** 중간(SSNew2 선택행)의 6키를 SSNew3 전 행에 스탬프. [mtd15_exec6+mtd17_exec6 통합] */
export function stampItemKeys(
  rows: Record<string, unknown>[],
  parent: { BizUnit: unknown; SpecSeq: unknown; TemplateSeq: unknown; ProcTypeSeq: unknown; ProcTypeName: unknown; MINDATE: unknown },
): Record<string, unknown>[] {
  return rows.map((r) => ({ ...r, ...parent }));
}

/** SpecDetailNameK 코드헬프 선택(seq=SpecSerl) → SpecSerl+ControlNo+SpecDetailName+SpecDetailNameK 동시 주입.
 *  [mtd14_exec1 파라미터 코드헬프 2000144] — 신규행 키(SpecSerl)는 선택의 산물. */
export function applyDetailCellChange(
  data: Record<string, unknown>, field: string, value: unknown, specDetail: SpecDetail[],
): Record<string, unknown> {
  if (field === 'SpecDetailNameK') {
    const sel = specDetail.find((d) => Number(d.SpecSerl) === Number(value));
    if (sel) {
      return { ...data, SpecSerl: sel.SpecSerl, ControlNo: sel.ControlNo, SpecDetailName: sel.SpecDetailName, SpecDetailNameK: sel.SpecDetailNameK };
    }
  }
  return { ...data, [field]: value };
}

/** SSNew3 SpecDetailNameK 컬럼에 seqField 주입(코드헬프 curSeq=SpecSerl). */
export const SPEC_DETAIL_CODEHELP: Record<string, { seqField: string }> = {
  SpecDetailNameK: { seqField: 'SpecSerl' },
};
