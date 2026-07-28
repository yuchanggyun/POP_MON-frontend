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

/**
 * 쓰기 전송층 — 이 엔진을 쓰는 모든 저장 호출의 단일 통로.
 *
 * ★ `credentials: "include"`가 여기 한 곳에만 있어야 한다.
 *   NEXT_PUBLIC_API_URL이 절대 URL(http://172.18.100.155:3003)이라 저장 요청은 **교차 출처**이고,
 *   fetch 기본값 `same-origin`으로는 `pop_sess` 쿠키가 전송되지 않는다. 쿠키가 없으면 백엔드
 *   PopSessionGuard가 401을 던져 [저장]이 죽는다. 백엔드 CORS(main.ts: credentials:true +
 *   origin 화이트리스트 반사)는 이미 준비돼 있어 프론트는 이 옵션 하나면 된다.
 *   → 화면 로컬에 fetch를 새로 만들지 말고 반드시 이 함수를 경유하라. 같은 한 줄을 화면마다
 *     흩어 두면 새 화면에서 또 누락된다(2026-07-29 8회차에 실제로 5화면 전부 누락).
 *
 * 저장 응답 계약은 화면마다 다르다(단일 {ok,rows} / 2체인 {ok,master,detail} /
 * {ok,results:{...}} / {ok,result}). 그래서 파싱은 호출자에게 남기고 raw만 반환한다.
 * 공통인 것은 전송 옵션과 에러 메시지 추출 두 가지뿐이며, 그 둘만 여기서 책임진다.
 *
 * @param apiBaseOverride `?apiBase=` 진단용 오버라이드(jegwan 관용구). work-entry·
 *   proc-flow-manage 화면이 이 관용구를 쓰므로, 전송층을 여기로 수렴시키면서 함께 받는다.
 *   미지정(undefined/null)이면 기존과 동일하게 NEXT_PUBLIC_API_URL을 쓴다 — 기존 호출부 무영향.
 */
export async function postRaw(
  path: string,
  body: unknown,
  apiBaseOverride?: string | null,
): Promise<unknown> {
  const res = await fetch(`${apiBaseOverride || apiBase()}${path}`, {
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
  return raw;
}

export async function postJson(path: string, body: unknown): Promise<WriteResult> {
  return writeResponseSchema.parse(await postRaw(path, body)).data ?? { ok: false, rows: [] };
}
