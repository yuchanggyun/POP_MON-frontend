// app/(protected)/pop/in-rate/_lib/api.ts
// 백엔드 /api/pop/in-rate/* 호출 + zod 경계 검증 (work-entry 관용구)

import { z } from "zod";

const strN = z.string().nullable();

export const inRateRowSchema = z.object({
  bizUnit: z.number(),
  specSeq: z.number(),
  modelSeq: z.number(),
  modelName: z.string(),
  serialNo: z.string(),
  procTypeName1: strN,
  inRate1: strN,
  inQty1: strN,
  procTypeName2: strN,
  inRate2: strN,
  inQty2: strN,
  procTypeName3: strN,
  inRate3: strN,
  inQty3: strN,
  procTypeName4: strN,
  inRate4: strN,
  inQty4: strN,
  procTypeName5: strN,
  inRate5: strN,
  inQty5: strN,
});
export type InRateRow = z.infer<typeof inRateRowSchema>;

const inRateResponseSchema = z.object({
  data: z.object({
    total: z.number(),
    rows: z.array(inRateRowSchema),
  }),
});

const filtersSchema = z.object({
  data: z.object({
    factUnits: z.array(
      z.object({
        factUnit: z.number(),
        factUnitName: z.string(),
        bizUnit: z.number(),
      }),
    ),
    specs: z.array(
      z.object({
        specSeq: z.number(),
        specName: z.string(),
        bizUnit: z.number(),
      }),
    ),
    models: z.array(
      z.object({
        modelSeq: z.number(),
        modelName: z.string(),
        bizUnit: z.number(),
      }),
    ),
  }),
});
export type InRateFilters = z.infer<typeof filtersSchema>["data"];

const quantitiesSchema = z.object({
  data: z.object({
    status: z.enum(["ready", "computing", "error"]),
    computedAt: z.string().nullable(),
    asOf: z.string().nullable().optional(),
    rows: z.array(
      z.object({
        modelSeq: z.number(),
        serialNo: z.string(),
        procTypeName: z.string(),
        needQty: z.number(),
        delvQty: z.number(),
        delvInQty: z.number(),
        outQty: z.number(),
      }),
    ),
  }),
});
export type InRateQuantities = z.infer<typeof quantitiesSchema>["data"];
export type InRateQtyRow = InRateQuantities["rows"][number];

const delayRowSchema = z.object({
  modelSeq: z.number(),
  modelName: z.string(),
  serialNo: z.string(),
  procTypeName: z.string(),
  itemSeq: z.number(),
  itemNo: z.string(),
  itemName: z.string(),
  needQty: z.number(),
  delvQty: z.number(),
  delvInQty: z.number(),
  outQty: z.number(),
  // 회사 룰 4종 (2026-07-15): 발주 단계 승계 — 구백엔드 호환 위해 optional
  poReqQty: z.number().optional(),
  poQty: z.number().optional(),
  shortQty: z.number(),
  shortOutQty: z.number(),
  category: z.enum(["unreceived", "req_pending", "po_pending", "unissued"]),
  requestDate: z.string().optional(),
  reqOverdueDays: z.number().optional(),
  flowSrt: z.string(),
  flowEnd: z.string(),
  delayDays: z.number(),
});
export type InRateDelayRow = z.infer<typeof delayRowSchema>;
export type DelayCategoryKey = InRateDelayRow["category"];

/** 미입고 예상 2종 — 아직 발주 전, 구매예정일 경과 */
export const isExpectedShortage = (c: DelayCategoryKey): boolean =>
  c === "req_pending" || c === "po_pending";

/** 카테고리별 부족수량 — 미불출은 불출부족, 나머지(미입고·예상)는 입고부족 */
export const delayShortOf = (r: InRateDelayRow): number =>
  r.category === "unissued" ? r.shortOutQty : r.shortQty;

const delaysSchema = z.object({
  data: z.object({
    status: z.enum(["ready", "computing", "error"]),
    computedAt: z.string().nullable(),
    asOf: z.string().nullable().optional(),
    rows: z.array(delayRowSchema),
  }),
});
export type InRateDelays = z.infer<typeof delaysSchema>["data"];

function apiUrl(apiBaseOverride: string | null): string {
  // ?apiBase= 진단용 오버라이드 (jegwan 관용구)
  return apiBaseOverride || process.env.NEXT_PUBLIC_API_URL || "";
}

export type InRateQuery = {
  factUnit: number;
  specSeq: number;
  modelSeq: number;
  serialNo: string;
};

export async function fetchInRate(
  query: InRateQuery,
  apiBase: string | null,
): Promise<{ total: number; rows: InRateRow[] }> {
  const qs = new URLSearchParams({
    factUnit: String(query.factUnit),
    specSeq: String(query.specSeq),
    modelSeq: String(query.modelSeq),
  });
  if (query.serialNo.trim() !== "") qs.set("serialNo", query.serialNo.trim());

  const response = await fetch(
    `${apiUrl(apiBase)}/api/pop/in-rate?${qs.toString()}`,
    { cache: "no-store" },
  );
  if (!response.ok) throw new Error(`조회 실패 (HTTP ${response.status})`);
  const body: unknown = await response.json();
  return inRateResponseSchema.parse(body).data;
}

export async function fetchInRateQuantities(
  factUnit: number,
  refresh: boolean,
  apiBase: string | null,
  asOf?: string | null,
): Promise<InRateQuantities> {
  const qs = new URLSearchParams({ factUnit: String(factUnit) });
  if (refresh) qs.set("refresh", "1");
  if (asOf) qs.set("asOf", asOf); // 'YYYY-MM-DD' — 백엔드가 정규화
  const response = await fetch(
    `${apiUrl(apiBase)}/api/pop/in-rate/quantities?${qs.toString()}`,
    { cache: "no-store" },
  );
  if (!response.ok) throw new Error(`수량 조회 실패 (HTTP ${response.status})`);
  const body: unknown = await response.json();
  return quantitiesSchema.parse(body).data;
}

export async function fetchInRateDelays(
  factUnit: number,
  refresh: boolean,
  apiBase: string | null,
  asOf?: string | null,
): Promise<InRateDelays> {
  const qs = new URLSearchParams({ factUnit: String(factUnit) });
  if (refresh) qs.set("refresh", "1");
  if (asOf) qs.set("asOf", asOf); // 'YYYY-MM-DD' — 백엔드가 정규화
  const response = await fetch(
    `${apiUrl(apiBase)}/api/pop/in-rate/delays?${qs.toString()}`,
    { cache: "no-store" },
  );
  if (!response.ok) throw new Error(`지연 조회 실패 (HTTP ${response.status})`);
  const body: unknown = await response.json();
  return delaysSchema.parse(body).data;
}

export async function fetchInRateFilters(
  apiBase: string | null,
): Promise<InRateFilters> {
  const response = await fetch(`${apiUrl(apiBase)}/api/pop/in-rate/filters`, {
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`콤보 조회 실패 (HTTP ${response.status})`);
  const body: unknown = await response.json();
  return filtersSchema.parse(body).data;
}
