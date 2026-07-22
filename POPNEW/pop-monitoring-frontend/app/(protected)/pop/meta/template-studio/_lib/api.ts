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

export async function postObject<T>(path: string, body: unknown, schema: z.ZodType<T>): Promise<T> {
  const res = await fetch(`${apiBase()}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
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
