// app/(protected)/svc/shipment-tc/_lib/api.ts
// 백엔드 /api/svc/shipment-tc 호출 + zod 경계 검증.
// SP EVDM_SSLInvoiceItemInfoQuery2 (shipment와 동일 SP) 원본 PascalCase 컬럼을 그대로 통과시킨다
// (백엔드가 EXEC 결과를 매핑 없이 반환 — recipe STEP B-1).

import { z } from "zod";
// 조회 타임아웃 가드 — Phase 3 정책(35s 상한 + 안내 문구)
import { isQueryTimeout, QUERY_TIMEOUT_MESSAGE, querySignal } from "../../_lib/query-defaults";

const strN = z.string().nullable().optional();
const numN = z.union([z.string(), z.number()]).nullable().optional();

// SP 출력 핵심 컬럼만 타입 지정, 나머지(70+열)는 passthrough로 허용
export const shipmentTcRowSchema = z
  .object({
    BizUnitName: strN,
    InvoiceSeq: numN,
    InvoiceDate: strN,
    InvoiceSerl: numN,
    InvoiceNo: strN,
    UMOutKindName: strN,
    CustName: strN,
    CustNo: strN,
    ItemName: strN,
    ItemNo: strN,
    Spec: strN,
    UnitName: strN,
    Qty: numN,
    Price: numN,
    CurAmt: numN,
    CurVAT: numN,
    TotCurAmt: numN,
    CurrName: strN,
    WHName: strN,
    SerialNo: strN,
    LotNo: strN,
    DeptName: strN,
    EmpName: strN,
    RemarkI: strN,
    DVPlaceName: strN,
  })
  .passthrough();
export type ShipmentTcRow = z.infer<typeof shipmentTcRowSchema>;

const responseSchema = z.object({
  data: z.object({
    total: z.number(),
    rows: z.array(shipmentTcRowSchema),
  }),
});

export type ShipmentTcQuery = {
  bizUnit?: string;
  invoiceDateFr?: string;
  invoiceDateTo?: string;
  invoiceNo?: string;
  custNo?: string;
  itemNo?: string;
  serialNo?: string;
  isDelvCfm?: string;
};

function apiUrl(apiBaseOverride: string | null): string {
  return apiBaseOverride || process.env.NEXT_PUBLIC_API_URL || "";
}

export async function fetchShipmentTc(
  query: ShipmentTcQuery,
  apiBase: string | null = null,
): Promise<{ total: number; rows: ShipmentTcRow[] }> {
  const qs = new URLSearchParams();
  if (query.bizUnit) qs.set("bizUnit", query.bizUnit);
  if (query.invoiceDateFr) qs.set("invoiceDateFr", query.invoiceDateFr);
  if (query.invoiceDateTo) qs.set("invoiceDateTo", query.invoiceDateTo);
  if (query.invoiceNo) qs.set("invoiceNo", query.invoiceNo);
  if (query.custNo) qs.set("custNo", query.custNo);
  if (query.itemNo) qs.set("itemNo", query.itemNo);
  if (query.serialNo) qs.set("serialNo", query.serialNo);
  if (query.isDelvCfm) qs.set("isDelvCfm", query.isDelvCfm);

  let response: Response;
  try {
    response = await fetch(
      `${apiUrl(apiBase)}/api/svc/shipment-tc${qs.toString() ? `?${qs.toString()}` : ""}`,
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
