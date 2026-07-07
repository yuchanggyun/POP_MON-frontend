// app/(protected)/pop/proc-flow-manage/_lib/api.ts
// POP 공정흐름진행관리(PgmSeq 2003810) API — 조회 2 + 쓰기 3 + 게이트 상태.
// 스펙: docs/superpowers/specs/2026-07-07-pop-proc-flow-manage-web-design.md
// 날짜 와이어 포맷: nchar(8) 'YYYYMMDD' (CompleteDate/PlannedDate — 2026-07-07 실측).

import { z } from "zod";
import { apiUrl } from "../../_shared/procFlowApi";

const num = z.number();
const numN = z.number().nullable();
const strN = z.string().nullable();

/* ---------- nchar/날짜 유틸 ---------- */

/** nchar 트레일링 공백 제거 (null → '') */
export function nstr(v: string | null | undefined): string {
  return (v ?? "").trim();
}

/** 'YYYYMMDD' → 'YYYY-MM-DD' (그리드 표기) */
export function formatYmd(v: string | null | undefined): string {
  const s = nstr(v);
  if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  return s;
}

/** 'YYYYMMDD' → date input value 'YYYY-MM-DD' ('' 유지) */
export const ymdToInput = (v: string | null | undefined): string => {
  const s = nstr(v);
  return /^\d{8}$/.test(s) ? formatYmd(s) : "";
};

/** date input 'YYYY-MM-DD' → 'YYYYMMDD' ('' 유지) */
export const inputToYmd = (v: string): string => v.replaceAll("-", "");

/* ---------- 조회: 생산계획(SS1) / 실적입력(SS2) ---------- */

const planRowSchema = z
  .object({
    ProdPlanSeq: num,
    ProdPlanNo: z.string(),
    ModelSeq: numN.optional(),
    ModelName: strN.optional(),
    SerialNo: strN.optional(),
    // ATT(factUnit=4) 분기는 SpecSeq/SalesArea 미반환 (스펙 §1.3) — optional
    SpecSeq: numN.optional(),
    SalesArea: strN.optional(),
    CompleteRate: strN.optional(),
  })
  .loose();
export type PlanRow = z.infer<typeof planRowSchema>;

const entryRowSchema = z
  .object({
    ProdPlanSeq: num,
    ProdPlanNo: z.string(),
    ItemNo: strN.optional(),
    ModelSeq: numN.optional(),
    ModelName: strN.optional(),
    SerialNo: strN.optional(),
    ProcTypeSeq: numN.optional(),
    ProcTypeName: strN.optional(),
    PlannedDate: strN.optional(),
    TemplateSeq: num,
    CompleteDate: strN.optional(),
    WorkingIssue: strN.optional(),
    Remark: strN.optional(),
    CompleteYN: strN.optional(),
    TemplatProcNo: strN.optional(),
  })
  .loose();
export type EntryRow = z.infer<typeof entryRowSchema>;

/** 실적입력 행 식별키 = 저장 테이블 키 (ProdPlanSeq+TemplateSeq+ProcTypeSeq) */
export const entryKey = (r: EntryRow): string =>
  `${r.ProdPlanSeq}-${r.TemplateSeq}-${r.ProcTypeSeq ?? 0}`;

async function getData<T>(
  path: string,
  schema: z.ZodType<T>,
  apiBase: string | null,
): Promise<T | null> {
  const response = await fetch(`${apiUrl(apiBase)}${path}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body: unknown = await response.json().catch(() => null);
  if (body === null) throw new Error("응답 본문이 올바른 JSON이 아닙니다.");
  const parsed = z
    .object({ success: z.boolean(), data: schema.nullable() })
    .parse(body);
  return parsed.data;
}

export const fetchPlans = async (
  params: { factUnit: number },
  apiBase: string | null,
): Promise<PlanRow[]> =>
  (await getData(
    `/api/at/pop-work-entry/proc-flow-plans?factUnit=${params.factUnit}`,
    z.array(planRowSchema),
    apiBase,
  )) ?? [];

export const fetchEntries = async (
  params: { factUnit: number; prodPlanNo: string },
  apiBase: string | null,
): Promise<EntryRow[]> => {
  const qs = new URLSearchParams({
    factUnit: String(params.factUnit),
    prodPlanNo: params.prodPlanNo,
  });
  return (
    (await getData(
      `/api/at/pop-work-entry/proc-flow-entries?${qs.toString()}`,
      z.array(entryRowSchema),
      apiBase,
    )) ?? []
  );
};

export const fetchWriteStatus = async (
  apiBase: string | null,
): Promise<boolean> =>
  (
    await getData(
      `/api/at/pop-work-entry/proc-flow-write-status`,
      z.object({ enabled: z.boolean() }),
      apiBase,
    )
  )?.enabled ?? false;

/* ---------- 쓰기: 저장/토글/삭제 ---------- */

export interface EntryPatch {
  workingIssue?: string;
  remark?: string;
  /** 'YYYYMMDD' | '' */
  completeDate?: string;
  completeYN?: "0" | "1";
}

export interface ChkRowPayload {
  prodPlanSeq: number;
  templateSeq: number;
  procTypeSeq: number;
  modelSeq: number;
  serialNo: string;
  workingIssue?: string;
  remark?: string;
  completeDate?: string;
  completeYN: "0" | "1";
}

/**
 * EntryRow(+편집 패치) → 쓰기 페이로드.
 * completeDate는 빈 값이면 필드 생략 (백엔드 @Matches 8자리 검증과 정합).
 * 토글은 patch 없이 원행 그대로 — SP가 항상 전송값을 저장하므로(함정②)
 * 원행 CompleteDate 재전송이 곧 원복 가능성 보장.
 */
export function entryToPayload(row: EntryRow, patch?: EntryPatch): ChkRowPayload {
  const completeDate = patch?.completeDate ?? nstr(row.CompleteDate);
  const payload: ChkRowPayload = {
    prodPlanSeq: row.ProdPlanSeq,
    templateSeq: row.TemplateSeq,
    procTypeSeq: row.ProcTypeSeq ?? 0,
    modelSeq: row.ModelSeq ?? 0,
    serialNo: nstr(row.SerialNo),
    workingIssue: patch?.workingIssue ?? nstr(row.WorkingIssue),
    remark: patch?.remark ?? nstr(row.Remark),
    completeYN: patch?.completeYN ?? (nstr(row.CompleteYN) === "1" ? "1" : "0"),
  };
  if (/^\d{8}$/.test(completeDate)) payload.completeDate = completeDate;
  return payload;
}

const writeResponseSchema = z.object({
  success: z.boolean(),
  data: z
    .object({
      ok: z.boolean(),
      rows: z.array(
        z
          .object({
            Status: numN.optional(),
            Result: strN.optional(),
          })
          .loose(),
      ),
    })
    .nullable(),
});

export type WriteResult = {
  ok: boolean;
  rows: { Status?: number | null; Result?: string | null }[];
};

async function postJson(
  path: string,
  body: unknown,
  apiBase: string | null,
): Promise<WriteResult> {
  const response = await fetch(`${apiUrl(apiBase)}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const raw: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const msg =
      (raw as { error?: { message?: string } } | null)?.error?.message ??
      `HTTP ${response.status}`;
    throw new Error(msg);
  }
  if (raw === null) throw new Error("응답 본문이 올바른 JSON이 아닙니다.");
  const parsed = writeResponseSchema.parse(raw);
  return parsed.data ?? { ok: false, rows: [] };
}

export const postChkSave = (
  rows: ChkRowPayload[],
  apiBase: string | null,
): Promise<WriteResult> =>
  postJson("/api/at/pop-work-entry/proc-flow-chk-save", { rows }, apiBase);

export const postChkToggle = (
  row: ChkRowPayload,
  apiBase: string | null,
): Promise<WriteResult> =>
  postJson("/api/at/pop-work-entry/proc-flow-chk-toggle", { row }, apiBase);

export const postChkDelete = (
  rows: ChkRowPayload[],
  apiBase: string | null,
): Promise<WriteResult> =>
  postJson("/api/at/pop-work-entry/proc-flow-chk-delete", { rows }, apiBase);
