// 화면6 공정템플릿계획(2003606) — 순수 함수 모음(React/DOM 무의존, vitest 대상).
// 설계: docs/superpowers/specs/2026-09-03-proc-template-plan-redesign-design.md
// 원본 Lua 포팅: mtd3_exec4(그룹행 ProcTypeSeq='0' 전컬럼 잠금) · mtd5_exec7(저장 후 재조회는 Client).
import type { LookupRow } from "../../_meta-crud/types";

/** 서버(evdm_SPDPOPProcTemplatView) AllManHour = WorkerQty * 8.5 와 동일 상수 — 편집 중 즉시 표시용. */
export const MAN_HOUR_PER_WORKER = 8.5;

export type PlanRowData = Record<string, unknown>;

export interface Lookups {
  templates: LookupRow[]; // 코드헬프 2000141
  procLocs: LookupRow[]; // 코드헬프 2000140
}

/** 저장 페이로드(백엔드 dto/save.dto.ts SaveRow와 1:1). PoPProcSeq/PoPProcSerl은 테이블 컬럼이 아니라 제외. */
export interface SaveRow {
  TemplateSeq: number;
  TemplatProcNo: string;
  ProcTypeSeq: number;
  ProcTypeProcNo: string;
  ProcSeq: number;
  ProcLocSeq: number;
  WorkStrDay: string;
  WorkStrTime: string;
  WorkEndDay: string;
  WorkEndTime: string;
  WorkerQty: number;
}

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const str = (v: unknown): string => (v == null ? "" : String(v));

/** EVDM_TPDPOPTemplatePlan 실PK 5필드 합성키 — /schedule 전 행이 PoPProcSeq=0/PoPProcSerl=0이라 필수. */
export function rowKeyOf(d: PlanRowData): string {
  return `${str(d.TemplateSeq)}_${str(d.TemplatProcNo)}_${str(d.ProcTypeSeq)}_${str(d.ProcTypeProcNo)}_${str(d.ProcSeq)}`;
}

export function withRowKey(rows: PlanRowData[]): PlanRowData[] {
  return rows.map((r) => ({ ...r, _rowKey: rowKeyOf(r) }));
}

/** 그룹행(공정그룹 헤더) = ProcTypeSeq 0/'0'/null. Lua mtd3_exec4 판정과 동일. */
export function isGroupHeader(d: PlanRowData): boolean {
  return num(d.ProcTypeSeq) === 0;
}

/** 편집 잠금: 조회된 그룹행만. 신규(A) 빈행은 ProcTypeSeq=0이지만 사용자가 채워야 하므로 열어 둔다. */
export function isLockedRow(row: { state: string; data: PlanRowData }): boolean {
  return row.state !== "A" && isGroupHeader(row.data);
}

/** SP가 ProcName에 REPLICATE('  ', LEVEL)로 넣어 준 선행공백 → 2칸당 1레벨. */
export function indentLevel(procName: unknown): number {
  const s = typeof procName === "string" ? procName : "";
  const lead = s.length - s.replace(/^ +/, "").length;
  return Math.floor(lead / 2);
}

/** 총공수 표시: 정수는 그대로(17), 소수는 1자리(8.5), 빈값은 "". 숫자 아님은 원문. */
export function formatManHour(v: unknown): string {
  if (v == null || v === "") return "";
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v);
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/** 셀 변경 변환(useCrudGrid.updateCell의 transform). 항상 새 객체 반환. */
export function applyCellChange(d: PlanRowData, field: string, value: unknown, lk: Lookups): PlanRowData {
  if (field === "ProcLocName") {
    const hit = lk.procLocs.find((it) => String(it.seq) === String(value));
    return hit
      ? { ...d, ProcLocSeq: hit.seq, ProcLocName: hit.name }
      : { ...d, ProcLocSeq: 0, ProcLocName: "" };
  }
  if (field === "WorkerQty") {
    return { ...d, WorkerQty: value, AllManHour: num(value) * MAN_HOUR_PER_WORKER };
  }
  return { ...d, [field]: value };
}

/** 변경행 → 저장 페이로드. ProcTypeSeq<=0(그룹행·공정 미지정 신규행)은 서버가 드롭하므로 선제외. */
export function buildSavePayload(rows: { data: PlanRowData }[]): SaveRow[] {
  return rows
    .filter((r) => num(r.data.ProcTypeSeq) > 0)
    .map((r) => ({
      TemplateSeq: num(r.data.TemplateSeq),
      TemplatProcNo: str(r.data.TemplatProcNo),
      ProcTypeSeq: num(r.data.ProcTypeSeq),
      ProcTypeProcNo: str(r.data.ProcTypeProcNo),
      ProcSeq: num(r.data.ProcSeq),
      ProcLocSeq: num(r.data.ProcLocSeq),
      WorkStrDay: str(r.data.WorkStrDay),
      WorkStrTime: str(r.data.WorkStrTime),
      WorkEndDay: str(r.data.WorkEndDay),
      WorkEndTime: str(r.data.WorkEndTime),
      WorkerQty: num(r.data.WorkerQty),
    }));
}

/** "신규" 버튼(원화면 PgmMethodType 138008 빈행 추가) 기본값. */
export function newRowDefaults(templateSeq: number): PlanRowData {
  return {
    PoPProcSeq: 0,
    PoPProcSerl: 0,
    TemplateSeq: templateSeq,
    TemplatProcNo: "",
    ProcTypeSeq: 0,
    ProcTypeProcNo: "",
    ProcSeq: 0,
    ProcName: "",
    StdWorkTime: 0,
    ProcLocSeq: 0,
    ProcLocName: "",
    WorkStrDay: "",
    WorkStrTime: "",
    WorkEndDay: "",
    WorkEndTime: "",
    WorkerQty: 0,
    AllManHour: 0,
  };
}

/** MERGE 체인 응답 rows 중 거부행(Status≠0)의 Result/Message 표면화. */
export function extractSaveError(result: unknown): string {
  const rows = (result as { rows?: PlanRowData[] } | null)?.rows ?? [];
  const bad = rows.find((r) => num(r.Status) !== 0);
  return str(bad?.Result ?? bad?.Message) || "저장 거부(원인 불명)";
}

/** 딥링크 `?templateSeq=N` — 양의 정수만 허용. */
export function parseTemplateSeqParam(v: string | null): number {
  if (v == null || !/^\d+$/.test(v)) return 0;
  const n = Number(v);
  return n > 0 ? n : 0;
}
