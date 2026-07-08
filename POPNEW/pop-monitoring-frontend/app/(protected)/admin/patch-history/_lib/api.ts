// 백엔드 /api/admin/patch-history/* 호출 + zod 경계검증. call<T>는 parts/item-category/_lib/api.ts 관용구.
import { z } from "zod";

const strN = z.string().nullable();

const workRowSchema = z.object({
  module: strN, dbPatchSeq: z.number(), dbWorkSeq: z.number(), workName: strN,
  applyCount: z.number(), failCount: z.number(),
  startAt: strN, endAt: strN, userName: strN, isConfirm: strN,
});
const itemRowSchema = z.object({
  seq: z.number(), patchList: strN, fromDb: strN, toDb: strN,
  result: z.string(), remark: strN, userName: strN, lastDateTime: strN,
});
const summaryRowSchema = z.object({
  bucket: z.string(), applyCount: z.number(), failCount: z.number(), workCount: z.number(),
});
const moduleRowSchema = z.object({ dbPatchSeq: z.number(), dbPatchName: z.string() });

export type WorkRow = z.infer<typeof workRowSchema>;
export type ItemRow = z.infer<typeof itemRowSchema>;
export type SummaryRow = z.infer<typeof summaryRowSchema>;
export type ModuleRow = z.infer<typeof moduleRowSchema>;

export interface WorksFilter {
  from?: string; to?: string; module?: string; evdmOnly?: boolean; keyword?: string; failOnly?: boolean;
}

function apiUrl(): string { return process.env.NEXT_PUBLIC_API_URL || ""; }

async function call<T>(path: string, schema: z.ZodType<T>): Promise<T> {
  const res = await fetch(`${apiUrl()}${path}`, { cache: "no-store", headers: { "Content-Type": "application/json" } });
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = (body as { message?: string | string[] } | null)?.message;
    throw new Error(Array.isArray(msg) ? msg.join(", ") : (msg ?? `HTTP ${res.status}`));
  }
  return z.object({ success: z.boolean(), data: schema }).parse(body).data;
}

function qs(params: Record<string, string | boolean | undefined>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== "" && v !== false) sp.set(k, String(v)); });
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export function fetchModules(): Promise<ModuleRow[]> {
  return call(`/api/admin/patch-history/modules`, z.array(moduleRowSchema));
}
export function fetchSummary(from: string, to: string, groupBy: "month" | "module", evdmOnly: boolean): Promise<SummaryRow[]> {
  return call(`/api/admin/patch-history/summary${qs({ from, to, groupBy, evdmOnly })}`, z.array(summaryRowSchema));
}
export function fetchWorks(f: WorksFilter): Promise<WorkRow[]> {
  return call(`/api/admin/patch-history/works${qs({ ...f })}`, z.array(workRowSchema));
}
export function fetchItems(dbPatchSeq: number, dbWorkSeq: number): Promise<ItemRow[]> {
  return call(`/api/admin/patch-history/works/${dbPatchSeq}/${dbWorkSeq}/items`, z.array(itemRowSchema));
}
