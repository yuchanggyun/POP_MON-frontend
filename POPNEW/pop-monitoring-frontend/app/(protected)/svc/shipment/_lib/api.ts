// app/(protected)/svc/shipment/_lib/api.ts
// 백엔드 /api/svc/shipment 호출 + zod 경계 검증.
// 원 SP EVDM_SSLInvoiceItemInfoQuery2 (PgmSeq 2002618) — 백엔드가 핵심 컬럼을
// camelCase 로 매핑해 반환하고, 원본 PascalCase 컬럼도 함께 spread 되어 넘어온다
// (recipe STEP B-1 EXEC 경로). 매핑 안 된 나머지 컬럼은 passthrough로 허용.

import { z } from "zod";
// 조회 타임아웃 가드 — Phase 3 정책(35s 상한 + 안내 문구)
import { isQueryTimeout, QUERY_TIMEOUT_MESSAGE, querySignal } from "../../_lib/query-defaults";

const strN = z.string().nullable().optional();
const numN = z.union([z.string(), z.number()]).nullable().optional();

export const shipmentRowSchema = z
  .object({
    bizUnitName: strN,
    invoiceSeq: numN,
    invoiceDate: strN,
    invoiceSerl: numN,
    invoiceNo: strN,
    smExpKindName: strN,
    umOutKindName: strN,
    custName: strN,
    custNo: strN,
    custSeq: numN,
    itemName: strN,
    itemNo: strN,
    itemSeq: numN,
    spec: strN,
    unitName: strN,
    qty: numN,
    price: numN,
    currName: strN,
    curAmt: numN,
    curVAT: numN,
    totCurAmt: numN,
    domAmt: numN,
    domVAT: numN,
    totDomAmt: numN,
    whName: strN,
    remarkI: strN,
    empName: strN,
    deptName: strN,
    isDelvCfm: strN,
    serialNo: strN,
    lotNo: strN,
    owner: strN,
    dvPlaceName: strN,
    assureDateFr: strN,
    assureDateTo: strN,
    excavatorNo: strN,
    excavatorHogi: strN,
    orderNo: strN,
    buyer: strN,
    countryName: strN,
  })
  .passthrough();
export type ShipmentRow = z.infer<typeof shipmentRowSchema>;

const responseSchema = z.object({
  data: z.object({
    total: z.number(),
    rows: z.array(shipmentRowSchema),
  }),
});

export type ShipmentQuery = {
  invoiceDateFr: string; // 'YYYYMMDD' 필수
  invoiceDateTo: string; // 'YYYYMMDD' 필수
  bizUnit?: string;
  custNo?: string;
  itemNo?: string;
  invoiceNo?: string;
  serialNo?: string;
  lotNo?: string;
  contractNo?: string;
  umOutKind?: string;
  isDelvCfm?: string;
  excavatorHogi?: string;
  owner?: string;
};

function apiUrl(apiBaseOverride: string | null): string {
  // ?apiBase= 진단용 오버라이드 (jegwan/in-rate 관용구)
  return apiBaseOverride || process.env.NEXT_PUBLIC_API_URL || "";
}

export async function fetchShipment(
  query: ShipmentQuery,
  apiBase: string | null = null,
): Promise<{ total: number; rows: ShipmentRow[] }> {
  const qs = new URLSearchParams();
  qs.set("invoiceDateFr", query.invoiceDateFr);
  qs.set("invoiceDateTo", query.invoiceDateTo);
  if (query.bizUnit) qs.set("bizUnit", query.bizUnit);
  if (query.custNo) qs.set("custNo", query.custNo);
  if (query.itemNo) qs.set("itemNo", query.itemNo);
  if (query.invoiceNo) qs.set("invoiceNo", query.invoiceNo);
  if (query.serialNo) qs.set("serialNo", query.serialNo);
  if (query.lotNo) qs.set("lotNo", query.lotNo);
  if (query.contractNo) qs.set("contractNo", query.contractNo);
  if (query.umOutKind) qs.set("umOutKind", query.umOutKind);
  if (query.isDelvCfm) qs.set("isDelvCfm", query.isDelvCfm);
  if (query.excavatorHogi) qs.set("excavatorHogi", query.excavatorHogi);
  if (query.owner) qs.set("owner", query.owner);

  let response: Response;
  try {
    response = await fetch(
      `${apiUrl(apiBase)}/api/svc/shipment?${qs.toString()}`,
      { cache: "no-store", signal: querySignal() },
    );
  } catch (e) {
    if (isQueryTimeout(e)) throw new Error(QUERY_TIMEOUT_MESSAGE);
    throw e;
  }
  if (!response.ok) throw new Error(`조회 실패 (HTTP ${response.status})`);
  const body: unknown = await response.json();
  return responseSchema.parse(body).data;
}
