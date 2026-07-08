// app/(protected)/parts/wh-stock/_lib/api.ts
// 백엔드 /api/parts/wh-stock/* 호출 + zod 경계 검증 (Task 5 REST 소비)
// 조정①: 단위별조회(isUnitQry)는 원본 ERP SP 선재 GROUP BY 버그로 미지원 → 조회 파라미터 전송하지 않음

import { z } from "zod";

const comboSchema = z.object({ seq: z.number(), name: z.string() });
const columnSchema = z.object({ colIdx: z.number(), inOut: z.string(), kindName: z.string() });
const rowSchema = z.object({
  rowIdx: z.number(), whKindName: z.string(), whName: z.string(), functionWHName: z.string(),
  itemName: z.string(), itemNo: z.string(), spec: z.string(), unitName: z.string(), assetName: z.string(),
  prevQty: z.number(), inQty: z.number(), outQty: z.number(), stockQty: z.number(), itemSeq: z.number(),
  itemClassLName: z.string(), itemClassMName: z.string(), itemClassSName: z.string(),
  smPurKindName: z.string(), custName: z.string(), categorySeq: z.number(), categoryCode: z.string(),
  cells: z.record(z.string(), z.number()),
});
const summarySchema = z.object({
  categorySeq: z.number(), categoryCode: z.string(), itemCount: z.number(),
  prevQty: z.number(), inQty: z.number(), outQty: z.number(), stockQty: z.number(),
});
const resultSchema = z.object({
  columns: z.array(columnSchema), rows: z.array(rowSchema), summary: z.array(summarySchema),
});

export type ComboRow = z.infer<typeof comboSchema>;
export type StockColumn = z.infer<typeof columnSchema>;
export type StockRow = z.infer<typeof rowSchema>;
export type StockSummaryRow = z.infer<typeof summarySchema>;
export type StockResult = z.infer<typeof resultSchema>;

export interface StockFilters {
  bizUnit: number; dateFr: string; dateTo: string; factUnit: number; whSeq: number;
  smWHKind: number; assetSeq: number; itemName: string; itemNo: string; spec: string;
  itemClassLSeq: number; itemClassMSeq: number; itemClassSSeq: number;
  qryType: "S" | "B"; isUnitQry: boolean; categorySeq: number; // 0전체 / -1미지정 / N
}

function apiUrl(): string { return process.env.NEXT_PUBLIC_API_URL || ""; }
async function getData<T>(path: string, schema: z.ZodType<T>): Promise<T> {
  const response = await fetch(`${apiUrl()}${path}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body: unknown = await response.json();
  return z.object({ success: z.boolean(), data: schema }).parse(body).data;
}

const base = "/api/parts/wh-stock";
export const fetchBizUnits = () => getData(`${base}/biz-units`, z.array(comboSchema));
export const fetchWhKinds = () => getData(`${base}/wh-kinds`, z.array(comboSchema));
export const fetchWarehouses = (bizUnit: number) =>
  getData(`${base}/warehouses?bizUnit=${bizUnit}`, z.array(comboSchema));
export const fetchItemAssets = () => getData(`${base}/item-assets`, z.array(comboSchema));
export const fetchItemClasses = (level: "L" | "M" | "S", parentSeq: number) =>
  getData(`${base}/item-classes?level=${level}&parentSeq=${parentSeq}`, z.array(comboSchema));

export const fetchStock = (f: StockFilters): Promise<StockResult> => {
  const p = new URLSearchParams();
  p.set("bizUnit", String(f.bizUnit));
  p.set("dateFr", f.dateFr.replaceAll("-", ""));
  p.set("dateTo", f.dateTo.replaceAll("-", ""));
  if (f.factUnit > 0) p.set("factUnit", String(f.factUnit));
  if (f.whSeq > 0) p.set("whSeq", String(f.whSeq));
  if (f.smWHKind > 0) p.set("smWHKind", String(f.smWHKind));
  if (f.assetSeq > 0) p.set("assetSeq", String(f.assetSeq));
  if (f.itemName.trim()) p.set("itemName", f.itemName.trim());
  if (f.itemNo.trim()) p.set("itemNo", f.itemNo.trim());
  if (f.spec.trim()) p.set("spec", f.spec.trim());
  if (f.itemClassLSeq > 0) p.set("itemClassLSeq", String(f.itemClassLSeq));
  if (f.itemClassMSeq > 0) p.set("itemClassMSeq", String(f.itemClassMSeq));
  if (f.itemClassSSeq > 0) p.set("itemClassSSeq", String(f.itemClassSSeq));
  p.set("qryType", f.qryType);
  // 조정①: 원본 ERP SP(_SLGWHStockListDynamicQuery)의 단위별조회 경로는 선재 GROUP BY 버그로
  // 실서버 에러(웹 SP 파리티 일치). isUnitQry는 UI에서 항상 false이며 '1'을 전송하지 않는다.
  if (f.categorySeq !== 0) p.set("categorySeq", String(f.categorySeq));
  return getData(`${base}/query?${p}`, resultSchema);
};
