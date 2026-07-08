// app/(protected)/pop/_meta-crud/api.ts
// POP 메타 CRUD 엔진 공용 fetch — work-entry/_lib/api.ts·_shared/procFlowApi.ts 관용구 재사용판.
// NEXT_PUBLIC_API_URL 사용, zod 경계 검증, 에러 메시지 추출.

import { z } from "zod";

export function apiBase(): string {
  return process.env.NEXT_PUBLIC_API_URL || "";
}

export async function getJson<T>(path: string, schema: z.ZodType<T>): Promise<T[]> {
  const res = await fetch(`${apiBase()}${path}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const parsed = z
    .object({ success: z.boolean(), data: z.array(schema).nullable() })
    .parse(await res.json());
  return parsed.data ?? [];
}

// 단일 객체 응답 언랩 — lookups처럼 { success, data:{...} }(배열 아님)에 사용.
// getJson은 data가 배열이라는 전제(z.array)라 객체 응답 파싱이 실패하므로 별도 유틸이 필요하다.
export async function getObject<T>(path: string, schema: z.ZodType<T>): Promise<T> {
  const res = await fetch(`${apiBase()}${path}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const parsed = z
    .object({ success: z.boolean(), data: schema.nullable() })
    .parse(await res.json());
  if (parsed.data == null) throw new Error("빈 응답");
  return parsed.data;
}

export interface WriteResult {
  ok: boolean;
  rows: Record<string, unknown>[];
}

// 전역 ResponseInterceptor가 { success, data:{ ok, rows }, meta }로 감싸므로 .data를 언랩한다
// (work-entry postJson 선례와 동일 계약).
const writeResponseSchema = z.object({
  success: z.boolean(),
  data: z
    .object({ ok: z.boolean(), rows: z.array(z.record(z.string(), z.unknown())) })
    .nullable(),
});

export async function postJson(path: string, body: unknown): Promise<WriteResult> {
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
  return writeResponseSchema.parse(raw).data ?? { ok: false, rows: [] };
}
