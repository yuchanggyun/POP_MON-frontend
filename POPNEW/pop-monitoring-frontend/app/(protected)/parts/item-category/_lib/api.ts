// app/(protected)/parts/item-category/_lib/api.ts
// 백엔드 /api/parts/item-categories · /api/parts/item-category-items[…/bulk] 호출 + zod 경계 검증

import { z } from "zod";

const categorySchema = z.object({
  categorySeq: z.number(), categoryCode: z.string(), stockPolicy: z.string(),
  riskLevel: z.string(), lifeCycle: z.string(), exampleAT: z.string(),
  exampleDR: z.string(), exampleCP: z.string(), remark: z.string(),
  sortSeq: z.number(), isUse: z.string(), itemCount: z.number(),
});
const searchRowSchema = z.object({
  itemSeq: z.number(), itemNo: z.string(), itemName: z.string(), spec: z.string(),
  assetName: z.string(), categorySeq: z.number(), categoryCode: z.string(), total: z.number(),
});
const searchResultSchema = z.object({
  rows: z.array(searchRowSchema), total: z.number(), page: z.number(), pageSize: z.number(),
});
const bulkErrorSchema = z.object({
  line: z.number(), itemNo: z.string(), categoryCode: z.string(), reason: z.string(),
});
const bulkReportSchema = z.object({
  validCount: z.number(), errors: z.array(bulkErrorSchema), applied: z.number(),
});

export type CategoryRow = z.infer<typeof categorySchema>;
export type ItemSearchRow = z.infer<typeof searchRowSchema>;
export type ItemSearchResult = z.infer<typeof searchResultSchema>;
export type BulkReport = z.infer<typeof bulkReportSchema>;
export interface CategoryBody {
  categoryCode: string; stockPolicy?: string; riskLevel?: string; lifeCycle?: string;
  exampleAT?: string; exampleDR?: string; exampleCP?: string; remark?: string;
  sortSeq?: number; isUse?: string;
}

function apiUrl(): string { return process.env.NEXT_PUBLIC_API_URL || ""; }

/**
 * 총괄 9회차(R-26 확대 봉쇄) S-13 선행 조치 — `credentials: "include"` 신설.
 *
 * NEXT_PUBLIC_API_URL이 절대 URL(http://172.18.100.155:3003)이라 이 화면의 저장 요청은
 * **교차 출처**다. fetch 기본값 `same-origin`으로는 `pop_sess` 쿠키가 전송되지 않는다.
 * 백엔드 쓰기 5개(POST/PUT/DELETE item-categories·item-category-items[/bulk])에
 * PopSessionGuard가 붙으므로, 이 한 줄이 없으면 [저장]이 전부 401로 죽는다.
 * 백엔드 CORS(main.ts: credentials:true + origin 화이트리스트 반사)는 이미 준비돼 있다.
 *
 * ⚠ 순서: 프론트(이 파일) → 백엔드 가드. 역순이면 화면이 먼저 죽는다.
 * ⚠ `...init` **뒤**에 둔다 — 호출부가 실수로 덮어쓰지 못하게 하는 단일 소스다.
 * ※ 엔진 전송층(`../../../pop/_meta-crud/api.ts` postRaw)은 POST 전용이라 이 화면의
 *   PUT/DELETE를 태울 수 없다. 그래서 화면 로컬 `call()`에 같은 옵션을 둔다.
 */
async function call<T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiUrl()}${path}`, {
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    ...init,
    credentials: "include", // pop_sess 쿠키 전송 → PopSessionGuard 통과 (교차 출처 필수)
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const msg = (body as { message?: string | string[] } | null)?.message;
    throw new Error(Array.isArray(msg) ? msg.join(", ") : (msg ?? `HTTP ${response.status}`));
  }
  return z.object({ success: z.boolean(), data: schema }).parse(body).data;
}

export const fetchCategories = () =>
  call("/api/parts/item-categories", z.array(categorySchema));
export const createCategory = (body: CategoryBody) =>
  call("/api/parts/item-categories", z.object({ categorySeq: z.number() }),
    { method: "POST", body: JSON.stringify(body) });
export const updateCategory = (categorySeq: number, body: CategoryBody) =>
  call(`/api/parts/item-categories/${categorySeq}`, z.object({ categorySeq: z.number() }),
    { method: "PUT", body: JSON.stringify(body) });
export const deleteCategory = (categorySeq: number) =>
  call(`/api/parts/item-categories/${categorySeq}`, z.object({ categorySeq: z.number() }),
    { method: "DELETE" });

export const searchItems = (q: { query: string; categorySeq: number; unassigned: boolean; page: number }) => {
  const p = new URLSearchParams();
  if (q.query) p.set("query", q.query);
  if (q.categorySeq > 0) p.set("categorySeq", String(q.categorySeq));
  if (q.unassigned) p.set("unassigned", "1");
  p.set("page", String(q.page)); p.set("pageSize", "50");
  return call(`/api/parts/item-category-items?${p}`, searchResultSchema);
};
export const assignItems = (items: { itemSeq: number; categorySeq: number | null }[]) =>
  call("/api/parts/item-category-items", z.object({ assigned: z.number(), cleared: z.number() }),
    { method: "PUT", body: JSON.stringify({ items }) });
export const bulkAssign = (dryRun: boolean, rows: { itemNo: string; categoryCode: string }[]) =>
  call("/api/parts/item-category-items/bulk", bulkReportSchema,
    { method: "POST", body: JSON.stringify({ dryRun, rows }) });
