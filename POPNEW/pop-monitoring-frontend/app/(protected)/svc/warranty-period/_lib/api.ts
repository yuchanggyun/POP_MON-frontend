// app/(protected)/svc/warranty-period/_lib/api.ts
// 판매보증기간관리 (PgmSeq 2002688) — 백엔드 /api/svc/warranty-period 호출 + zod 경계 검증.
// 조회 SP evdm_SSIASAssureQuery 최종 SELECT * FROM #EVDM_TSIASAssure (23열) 원본 컬럼명 그대로.

import { z } from 'zod';
// 조회 타임아웃 가드 — Phase 3 정책(35s 상한 + 안내 문구). 조회 fetch 에만 적용(쓰기 제외).
import { isQueryTimeout, QUERY_TIMEOUT_MESSAGE, querySignal } from '../../_lib/query-defaults';

const strN = z.string().nullable().optional();
const numN = z.number().nullable().optional();

/** 조회 SP #EVDM_TSIASAssure 완전 23열 (docs/superpowers/specs/_discovery/2026-07-23-svc-pgmseq.md §1) */
export const warrantyRowSchema = z
  .object({
    AssureSeq: z.number(),
    InOutDate: strN,
    InOutNo: strN,
    SourceKeySeq: numN,
    SourceKeySerl: strN,
    UMInOutType: numN,
    UMInOutTypeName: strN,
    ItemSeq: numN,
    ItemName: strN,
    ItemNo: strN,
    AssureDateFr: strN,
    AssureDateTo: strN,
    LotNo: strN,
    SerialNo: strN,
    Remark: strN,
    CustSeq: numN,
    CustName: strN,
    LastUserSeq: numN,
    LastDateTime: strN,
    BuyerSellDate: strN,
    BuyerCustName: strN,
    BuyerCustSeq: numN,
    BizUnit: numN,
  })
  .passthrough();
export type WarrantyRow = z.infer<typeof warrantyRowSchema>;

const listResponseSchema = z.object({
  data: z.object({
    total: z.number(),
    rows: z.array(warrantyRowSchema),
  }),
});

function apiUrl(apiBaseOverride: string | null): string {
  return apiBaseOverride || process.env.NEXT_PUBLIC_API_URL || '';
}

/** 검색조건 (SP OPENXML DataBlock1 필드 실측) — 전부 선택, 비우면 SP가 전체조회로 동작 */
export type WarrantyQuery = {
  umInOutType?: number;
  inOutNo?: string;
  inOutDateFr?: string;
  inOutDateTo?: string;
  custSeq?: number;
  itemSeq?: number;
  itemNo?: string;
  lotNo?: string;
  serialNo?: string;
  assureDateFr?: string;
  assureDateTo?: string;
  bizUnit?: number;
};

export async function fetchWarrantyRows(
  query: WarrantyQuery,
  apiBase: string | null,
): Promise<{ total: number; rows: WarrantyRow[] }> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === '' || v === 0) continue;
    qs.set(k, String(v));
  }
  let response: Response;
  try {
    response = await fetch(
      `${apiUrl(apiBase)}/api/svc/warranty-period${qs.size ? `?${qs.toString()}` : ''}`,
      { cache: 'no-store', signal: querySignal() },
    );
  } catch (e) {
    if (isQueryTimeout(e)) throw new Error(QUERY_TIMEOUT_MESSAGE);
    throw e;
  }
  if (!response.ok) throw new Error(`조회 실패 (HTTP ${response.status})`);
  const body: unknown = await response.json();
  return listResponseSchema.parse(body).data;
}

/** 수정 폼 필드 — evdm_SSIASAssureSave UPDATE 분기가 실제로 갱신하는 5개 컬럼만 (SP 소스 실측) */
export type WarrantyUpdateInput = {
  assureDateFr?: string;
  assureDateTo?: string;
  remark?: string;
  buyerSellDate?: string;
  buyerCustSeq?: string;
};

/**
 * 보증기간 수정 저장 — 백엔드 화면별 쓰기 게이트(SVC_WRITE_ENABLED_WARRANTY) OFF 상태라 항상 403이 온다.
 * Phase 2에서는 입력 UI만 제공하고 실제 반영은 하지 않는다(레시피 STEP D).
 * userSeq(감사 귀속, E2 개방 전 수정 FIX2) — page.tsx가 세션에서 읽어 Client → 여기까지 내려온다.
 *
 * ⚠ 총괄 9회차(R-26)로 갱신 — ":3003은 무인증(LAN 신뢰)"은 더 이상 사실이 아니다.
 *   PUT/DELETE 둘 다 PopSessionGuard가 붙어 방어 순서가 인증(401) → 게이트(403)로 바뀐다.
 *   apiUrl()이 절대 URL이라 교차 출처이므로 `credentials: "include"`가 없으면 401로 죽는다.
 *   ※ body/query의 userSeq는 감사 위조 여지가 남아 있다(세션 유도 전환은 별도 태스크).
 */
export async function saveWarrantyUpdate(
  assureSeq: number,
  body: WarrantyUpdateInput,
  userSeq: number,
  apiBase: string | null,
): Promise<void> {
  const response = await fetch(`${apiUrl(apiBase)}/api/svc/warranty-period/${assureSeq}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include', // pop_sess 쿠키 전송 → PopSessionGuard 통과 (교차 출처 필수)
    body: JSON.stringify({ ...body, userSeq }),
  });
  if (!response.ok) {
    if (response.status === 403) throw new Error('쓰기 비활성 — 이 화면은 현재 조회 전용입니다');
    throw new Error(`저장 실패 (HTTP ${response.status})`);
  }
}

/**
 * 보증기간 행 삭제 — 백엔드 쓰기 게이트 OFF 상태라 항상 403이 온다(레시피 STEP D).
 * userSeq(감사 귀속, FIX2) — DELETE는 이 화면 관례상 바디를 안 쓰므로 쿼리파라미터로 전달
 * (백엔드 컨트롤러가 `?userSeq=`를 받음).
 */
export async function deleteWarrantyRow(
  assureSeq: number,
  userSeq: number,
  apiBase: string | null,
): Promise<void> {
  const response = await fetch(
    `${apiUrl(apiBase)}/api/svc/warranty-period/${assureSeq}?userSeq=${userSeq}`,
    // 총괄 9회차(R-26) S-13 선행 — 교차 출처 pop_sess 쿠키 전송(PopSessionGuard 통과).
    { method: 'DELETE', credentials: 'include' },
  );
  if (!response.ok) {
    if (response.status === 403) throw new Error('쓰기 비활성 — 이 화면은 현재 조회 전용입니다');
    throw new Error(`삭제 실패 (HTTP ${response.status})`);
  }
}
