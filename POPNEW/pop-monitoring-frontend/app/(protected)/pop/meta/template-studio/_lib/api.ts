// app/(protected)/pop/meta/template-studio/_lib/api.ts
// 스튜디오 전용 fetch 유틸 + zod 경계 스키마 (studio.dto.ts / template-rules.ts 실측 필드 미러).
// GET은 화면5 공용 _meta-crud/api.ts의 getJson/getObject를 그대로 재사용한다.
// revise/activate 응답은 {ok,rows}가 아닌 스튜디오 전용 페이로드라 api.ts postJson 계약과 다르므로
// (화면5 Client의 postSave 이스케이프 해치와 동형) postObject만 로컬로 둔다.

import { z } from "zod";
import { apiBase } from "../../../_meta-crud/api";

export const versionEntrySchema = z.object({
  templateSeq: z.number(),
  templateName: z.string(),
  version: z.number(),
  status: z.string(),
  sourceSeq: z.number().nullable(),
  planCount: z.number(),
  startedPlanCount: z.number(),
});

export const groupSchema = z.object({
  rootSeq: z.number(),
  latestVersion: z.number(),
  versions: z.array(versionEntrySchema),
});

const anyRow = z.record(z.string(), z.unknown());
const ruleViolationSchema = z.object({
  rule: z.enum(["R1", "R2"]),
  row: z.number(),
  message: z.string(),
});

export const detailSchema = z.object({
  items: z.array(anyRow),
  schedule: z.array(anyRow),
  violations: z.array(ruleViolationSchema),
});

export const reviseResultSchema = z.object({
  newTemplateSeq: z.number(),
  version: z.number(),
});

export const activateResultSchema = z.object({ activated: z.literal(true) });

/** 복제 응답 — 개정과 동일 형태({newTemplateSeq, version:1}). */
export const cloneResultSchema = reviseResultSchema;

/**
 * 총괄 9회차(R-26) S-13 선행 — `credentials: "include"` 신설.
 * 이 함수는 /revise · /activate(둘 다 쓰기)의 유일한 통로다. apiBase()가 절대 URL이라
 * 교차 출처이고, 이 옵션 없이는 pop_sess 쿠키가 안 실려 백엔드 PopSessionGuard가 401을 던진다.
 * ※ 엔진 postRaw({ok,rows} 계약)는 이 화면의 응답 계약과 달라 재사용 불가 — 관용구만 맞춘다.
 */
export async function postObject<T>(path: string, body: unknown, schema: z.ZodType<T>): Promise<T> {
  const res = await fetch(`${apiBase()}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include", // pop_sess 쿠키 전송 → PopSessionGuard 통과 (교차 출처 필수)
    body: JSON.stringify(body),
  });
  const raw: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const msg =
      (raw as { message?: string; error?: { message?: string } } | null)?.error?.message ??
      (raw as { message?: string } | null)?.message ??
      `HTTP ${res.status}`;
    throw new Error(msg);
  }
  const parsed = z.object({ success: z.boolean(), data: schema.nullable() }).parse(raw);
  if (parsed.data == null) throw new Error("빈 응답");
  return parsed.data;
}
