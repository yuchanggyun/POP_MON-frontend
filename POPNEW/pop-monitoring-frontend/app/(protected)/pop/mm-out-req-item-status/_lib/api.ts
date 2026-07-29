// app/(protected)/pop/mm-out-req-item-status/_lib/api.ts
// 백엔드 /api/pop/mm-out-req-item-status/* 호출 + zod 경계 검증.
// zod 실패는 조용히 0건이 되지 않도록 반드시 throw.
import { z } from "zod";

/** SP 실측 15컬럼 (EVDM_SPDMMOutReqItemListQuery_NewTestWorkOrd) */
export const rowSchema = z.object({
  workOrderNo: z.string().nullable(),
  prodPlanNo: z.string().nullable(),
  workOrderSeq: z.number().nullable(),
  workOrderSerl: z.number().nullable(),
  assyItemName: z.string().nullable(),
  assyItemNo: z.string().nullable(),
  orderQty: z.number().nullable(),
  itemName: z.string().nullable(),
  itemNo: z.string().nullable(),
  itemSeq: z.number().nullable(),
  qty: z.number().nullable(),
  progQty: z.number().nullable(),
  leftQty: z.number().nullable(),
  inQty: z.number().nullable(),
  notInQty: z.number().nullable(),
});
export type Row = z.infer<typeof rowSchema>;

export const totalsSchema = z.object({
  orderQty: z.number(),
  qty: z.number(),
  progQty: z.number(),
  leftQty: z.number(),
  inQty: z.number(),
  notInQty: z.number(),
});
export type Totals = z.infer<typeof totalsSchema>;

/**
 * 조회 1회의 결과 스냅샷 (S-10 표준형).
 * 페이지를 넘길 때 서버에 다시 묻지 않는다 — 그 방식이 R-06의 원인이었다.
 */
const snapshotSchema = z.object({
  rows: z.array(rowSchema),
  rowCount: z.number(),
  /** ★ null = "총건수를 알 수 없음"(상한 도달). 0으로 대체 금지 */
  total: z.number().nullable(),
  atCap: z.boolean(),
  capN: z.number().nullable(),
  capSource: z.enum(["sql", "none"]),
  totals: totalsSchema,
  totalsPartial: z.boolean(),
  elapsedMs: z.number(),
  timeoutMs: z.number(),
});
export type RowsSnapshot = z.infer<typeof snapshotSchema>;

export const factUnitSchema = z.object({
  factUnit: z.number(),
  factUnitName: z.string(),
});
export type FactUnitRow = z.infer<typeof factUnitSchema>;
const factUnitsSchema = z.array(factUnitSchema);

function apiUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL || "";
}

interface Envelope<T> {
  success: boolean;
  data?: T;
  error?: { code?: string; message?: string };
}

async function readEnvelope(res: Response): Promise<unknown> {
  const body = (await res.json().catch(() => null)) as Envelope<unknown> | null;
  if (!res.ok) {
    throw new Error(body?.error?.message ?? `HTTP ${res.status}`);
  }
  return body?.data;
}

export interface MmOutReqItemStatusQuery {
  reqDate?: string; // YYYYMMDD
  reqDateTo?: string;
  workOrderNo?: string;
  factUnit?: number;
  // ※ page/pageSize 없음 — 서버가 400으로 거절한다(S-10).
}

/** 조회 — 이 호출 1번이 SP 1번이다. */
export async function fetchRows(
  query: MmOutReqItemStatusQuery,
): Promise<RowsSnapshot> {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === "") continue;
    params.set(k, String(v));
  }

  const response = await fetch(
    `${apiUrl()}/api/pop/mm-out-req-item-status/rows?${params.toString()}`,
    { cache: "no-store" },
  );
  const data = await readEnvelope(response);
  const parsed = snapshotSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error(
      `응답 형식 불일치: ${parsed.error.issues[0]?.path.join(".")}`,
    );
  }
  return parsed.data;
}

export async function fetchFactUnits(): Promise<FactUnitRow[]> {
  const response = await fetch(
    `${apiUrl()}/api/pop/mm-out-req-item-status/fact-units`,
    { cache: "no-store" },
  );
  const data = await readEnvelope(response);
  const parsed = factUnitsSchema.safeParse(data);
  if (!parsed.success) {
    throw new Error(
      `생산사업장 응답 형식 불일치: ${parsed.error.issues[0]?.path.join(".")}`,
    );
  }
  return parsed.data;
}
