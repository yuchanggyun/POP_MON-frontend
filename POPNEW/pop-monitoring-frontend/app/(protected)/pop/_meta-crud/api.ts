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

const writeResultSchema = z.object({
  ok: z.boolean(),
  rows: z.array(z.record(z.string(), z.unknown())),
});
export type WriteResult = z.infer<typeof writeResultSchema>;

export async function postJson(path: string, body: unknown): Promise<WriteResult> {
  const res = await fetch(`${apiBase()}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const j = (await res.json()) as { message?: string; error?: { message?: string } };
      msg = j?.error?.message ?? j?.message ?? msg;
    } catch {
      /* 본문 없는 에러 */
    }
    throw new Error(msg);
  }
  return writeResultSchema.parse(await res.json());
}
