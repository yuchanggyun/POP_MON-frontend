// app/(protected)/svc/parts-usage/_lib/api.ts
// 백엔드 /api/svc/parts-usage 호출 + zod 경계 검증
// 조회 SP EVDM_SSIASCustProcItemListQuery(Svc=2002863/PgmSeq=2003384) 출력 컬럼(#TSIASCustProcItemReq, 24열) 반영.
// LEFT OUTER JOIN / ISNULL 미적용 컬럼(RecvSeq·RecvNo·RecvDate·CustSeq·CustName·RecvName·Remark·SerialNo·LotNo·
// RecvDeptName·RecvEmpName)은 NULL 가능성을 열어둔다 (2026-07-24 .206 소스 실측).

import { z } from 'zod';
// 조회 타임아웃 가드 — Phase 3 정책(35s 상한 + 안내 문구)
import { isQueryTimeout, QUERY_TIMEOUT_MESSAGE, querySignal } from '../../_lib/query-defaults';

export const partsUsageRowSchema = z
  .object({
    QryType: z.number(),
    ReqSeq: z.number(),
    ReqSerl: z.number(),
    ItemName: z.string(),
    ItemNo: z.string(),
    UnitName: z.string(),
    UnitSeq: z.number(),
    ItemSeq: z.number(),
    Qty: z.number(),
    RecvSeq: z.number().nullable(),
    CostTypeName: z.string(),
    CostType: z.number(),
    RecvNo: z.string().nullable(),
    RecvDate: z.string().nullable(),
    CustSeq: z.number().nullable(),
    CustName: z.string().nullable(),
    RecvName: z.string().nullable(),
    Remark: z.string().nullable(),
    SerialNo: z.string().nullable(),
    LotNo: z.string().nullable(),
    RecvDeptName: z.string().nullable(),
    RecvEmpName: z.string().nullable(),
    ASProcName: z.string(),
    SMExpKindName: z.string(),
  })
  .passthrough();
export type PartsUsageRow = z.infer<typeof partsUsageRowSchema>;

const partsUsageResponseSchema = z.object({
  data: z.object({
    total: z.number(),
    rows: z.array(partsUsageRowSchema),
  }),
});

export type PartsUsageQuery = {
  bizUnit?: string;
  recvNo?: string;
  recvDateFr?: string;
  recvDateTo?: string;
  recvDeptSeq?: string;
  recvEmpSeq?: string;
  custSeq?: string;
  asProcCd?: string;
  itemSeq?: string;
  itemNo?: string;
  smExpKind?: string;
  lotNo?: string;
  serialNo?: string;
};

function apiUrl(apiBaseOverride: string | null): string {
  return apiBaseOverride || process.env.NEXT_PUBLIC_API_URL || '';
}

export async function fetchPartsUsage(
  query: PartsUsageQuery,
  apiBase: string | null = null,
): Promise<{ total: number; rows: PartsUsageRow[] }> {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value != null && value !== '') qs.set(key, value);
  }
  const suffix = qs.toString();
  let response: Response;
  try {
    response = await fetch(
      `${apiUrl(apiBase)}/api/svc/parts-usage${suffix ? `?${suffix}` : ''}`,
      { cache: 'no-store', signal: querySignal() },
    );
  } catch (e) {
    if (isQueryTimeout(e)) throw new Error(QUERY_TIMEOUT_MESSAGE);
    throw e;
  }
  if (!response.ok) throw new Error(`조회 실패 (HTTP ${response.status})`);
  const body: unknown = await response.json();
  return partsUsageResponseSchema.parse(body).data;
}
