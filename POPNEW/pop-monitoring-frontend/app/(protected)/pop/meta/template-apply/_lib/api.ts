// app/(protected)/pop/meta/template-apply/_lib/api.ts
// 재적용 전용 fetch 유틸 + zod 경계 스키마 (apply.dto.ts 실측 필드 미러).
// targets(배열)/preview(단일 객체)는 GET, execute(단일 객체)는 POST — 셋 다 스튜디오와 달리 페이로드가
// 전부 {success,data:T|T[]} 단순 언랩이라 ../../_meta-crud/api.ts의 getJson(배열)만 재사용하고,
// 단일 객체 GET·POST는 이 파일에 로컬로 둔다(template-studio/_lib/api.ts postObject와 동형 관용구).

import { z } from "zod";
import { apiBase } from "../../../_meta-crud/api";
import type { ApplyPreview, ApplyResult, ApplyStepDiff, ApplyTargetEntry } from "../behaviors";

/** 실패 응답에서 뽑아낸 HTTP 상태코드를 보존 — 409(드리프트)만 별도 UX(재조회 유도)가 필요하다. */
export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export const targetEntrySchema: z.ZodType<ApplyTargetEntry> = z.object({
  popProcSeq: z.number(),
  prodPlanSeq: z.number(),
  templateSeq: z.number(),
  templateName: z.string(),
  rootSeq: z.number(),
  version: z.number(),
  latestTemplateSeq: z.number(),
  latestVersion: z.number(),
  steps: z.number(),
  startedSteps: z.number(),
  unstartedSteps: z.number(),
  minSrtDate: z.string(),
  maxEndDate: z.string(),
});

const stepDiffSchema: z.ZodType<ApplyStepDiff> = z.object({
  kind: z.enum(["keep", "replace", "add", "drop"]),
  procTypeSeq: z.number(),
  procSeq: z.number(),
  templatProcNo: z.string(),
  procName: z.string().optional(),
  oldSrtDate: z.string().optional(),
  newSrtDate: z.string().optional(),
  popProcSerl: z.number().optional(),
});

const previewShape = {
  baseDate: z.string(),
  fromTemplateSeq: z.number(),
  toTemplateSeq: z.number(),
  kept: z.number(),
  replaced: z.number(),
  added: z.number(),
  dropped: z.number(),
  steps: z.array(stepDiffSchema),
};

export const previewSchema: z.ZodType<ApplyPreview> = z.object(previewShape);

export const applyResultSchema: z.ZodType<ApplyResult> = z.object({
  ...previewShape,
  applySeq: z.number(),
});

async function extractErrorMessage(res: Response): Promise<never> {
  const raw: unknown = await res.json().catch(() => null);
  const msg =
    (raw as { error?: { message?: string } } | null)?.error?.message ??
    (raw as { message?: string } | null)?.message ??
    `HTTP ${res.status}`;
  throw new ApiError(msg, res.status);
}

/** GET 단일 객체 언랩 — preview 전용(getJson은 배열 전제라 사용 불가). */
export async function getObject<T>(path: string, schema: z.ZodType<T>): Promise<T> {
  const res = await fetch(`${apiBase()}${path}`, { cache: "no-store" });
  if (!res.ok) await extractErrorMessage(res);
  const parsed = z.object({ success: z.boolean(), data: schema.nullable() }).parse(await res.json());
  if (parsed.data == null) throw new ApiError("빈 응답", res.status);
  return parsed.data;
}

/** GET 배열 언랩 — targets 전용(meta-crud getJson은 에러 미표면이라 로컬 대체). */
export async function getArray<T>(path: string, schema: z.ZodType<T>): Promise<T[]> {
  const res = await fetch(`${apiBase()}${path}`, { cache: "no-store" });
  if (!res.ok) await extractErrorMessage(res);
  const parsed = z.object({ success: z.boolean(), data: z.array(schema) }).parse(await res.json());
  return parsed.data;
}

/**
 * POST 단일 객체 언랩 — execute 전용({ok,rows} 계약이 아닌 ApplyResult 페이로드).
 *
 * 총괄 9회차(R-26) S-13 선행 — `credentials: "include"` 신설. apiBase()가 절대 URL이라
 * 교차 출처이고, 이 옵션 없이는 pop_sess 쿠키가 안 실려 백엔드 PopSessionGuard가 401을 던진다.
 * (GET targets/preview에는 가드를 걸지 않으므로 손대지 않는다 — 조회 무인증이 기존 규약이다.)
 */
export async function postObject<T>(path: string, body: unknown, schema: z.ZodType<T>): Promise<T> {
  const res = await fetch(`${apiBase()}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include", // pop_sess 쿠키 전송 → PopSessionGuard 통과 (교차 출처 필수)
    body: JSON.stringify(body),
  });
  if (!res.ok) await extractErrorMessage(res);
  const parsed = z.object({ success: z.boolean(), data: schema.nullable() }).parse(await res.json());
  if (parsed.data == null) throw new ApiError("빈 응답", res.status);
  return parsed.data;
}

export function fetchTargets(): Promise<ApplyTargetEntry[]> {
  return getArray("/api/pop/meta/apply/targets", targetEntrySchema);
}

export function fetchPreview(keys: {
  prodPlanSeq: number;
  popProcSeq: number;
  toTemplateSeq: number;
}): Promise<ApplyPreview> {
  const qs = new URLSearchParams({
    prodPlanSeq: String(keys.prodPlanSeq),
    popProcSeq: String(keys.popProcSeq),
    toTemplateSeq: String(keys.toTemplateSeq),
  });
  return getObject(`/api/pop/meta/apply/preview?${qs.toString()}`, previewSchema);
}

export function executeApply(keys: {
  prodPlanSeq: number;
  popProcSeq: number;
  toTemplateSeq: number;
}): Promise<ApplyResult> {
  return postObject("/api/pop/meta/apply/execute", keys, applyResultSchema);
}
