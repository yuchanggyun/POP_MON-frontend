// app/(protected)/svc/reception/_lib/api.ts
// 백엔드 /api/svc/reception 호출 + zod 경계 검증.
// 조회 SP evdm_SSIASCustRecvQuery(마스터)/evdm_SSIASCustRecvItemQuery(시트) 원본 PascalCase
// 컬럼을 그대로 통과시킨다(백엔드가 EXEC 결과를 매핑 없이 반환 — recipe STEP B-1).
// 쓰기(저장)는 화면별 게이트(SVC_WRITE_ENABLED_RECEPTION, Task E1)로 배선되어 있으나 이
// 태스크에서는 게이트를 켜지 않는다(env 미설정 유지) — 호출하면 항상 403이 온다.

import { z } from "zod";

const strN = z.string().nullable().optional();
const numN = z.union([z.string(), z.number()]).nullable().optional();

// 마스터(evdm_SSIASCustRecvQuery) 핵심 컬럼만 타입 지정, 나머지는 passthrough로 허용
export const receptionMasterSchema = z
  .object({
    RecvSeq: numN,
    RecvNo: strN,
    ASHClass: numN,
    ASMClass: numN,
    ASLClass: numN,
    ASHClassName: strN,
    ASMClassName: strN,
    ASLClassName: strN,
    RecvDate: strN,
    RecvTime: strN,
    RecvDeptName: strN,
    RecvEmpName: strN,
    ReqDate: strN,
    ReqTime: strN,
    ReqName: strN,
    ReqCall: strN,
    DeptName: strN,
    EmpName: strN,
    ChargeTypeName: strN,
    PJTName: strN,
    ItemNo: strN,
    ItemName: strN,
    Spec: strN,
    LotNo: strN,
    SerialNo: strN,
    Remark: strN,
    ASState: numN,
    CustSeq: numN,
    CustName: strN,
    Owner: strN,
    RecvName: strN,
    BizUnitName: strN,
    DVPlaceName: strN,
    DVPlaceAddr: strN,
    Address: strN,
    FinishExpDate: strN,
    DelvConditionName: strN,
    UMGuarantTypeName: strN,
    SMExpKindName: strN,
    AssureDateFr: strN,
    AssureDateTo: strN,
    UseDay: numN,
    ASCheck: strN,
  })
  .passthrough();
export type ReceptionMaster = z.infer<typeof receptionMasterSchema>;

// 시트(evdm_SSIASCustRecvItemQuery) — 완전 14열
export const receptionItemSchema = z
  .object({
    SuffName: strN,
    Hogi: strN,
    WorkOilCapa1: strN,
    WorkOilCapa2: strN,
    WorkPress: strN,
    AccGasPress: strN,
    BHCasPress1: strN,
    BHCasPress2: strN,
    ReliefPress: strN,
    UseTime: strN,
    ZipCD: strN,
    RecvSeq: numN,
    LastUserSeq: numN,
    LastDateTime: strN,
  })
  .passthrough();
export type ReceptionItem = z.infer<typeof receptionItemSchema>;

const responseSchema = z.object({
  data: z.object({
    master: receptionMasterSchema.nullable(),
    items: z.array(receptionItemSchema),
  }),
});

function apiUrl(apiBaseOverride: string | null): string {
  return apiBaseOverride || process.env.NEXT_PUBLIC_API_URL || "";
}

/**
 * 서비스접수 단건 조회 — RecvSeq 필수(원 SP 계약: 목록화면에서 Jump하는 단건 조회 전용,
 * 다른 필터필드는 원 SP에서도 최종 WHERE절 미사용).
 */
export async function fetchReception(
  recvSeq: string,
  apiBase: string | null = null,
): Promise<{ master: ReceptionMaster | null; items: ReceptionItem[] }> {
  const qs = new URLSearchParams();
  if (recvSeq.trim()) qs.set("recvSeq", recvSeq.trim());

  const response = await fetch(
    `${apiUrl(apiBase)}/api/svc/reception${qs.toString() ? `?${qs.toString()}` : ""}`,
    { cache: "no-store" },
  );
  if (!response.ok) throw new Error(`조회 실패 (HTTP ${response.status})`);
  const body: unknown = await response.json();
  return responseSchema.parse(body).data;
}

/**
 * 신규 서비스접수 저장 입력 — ReceptionWriteRepository(백엔드, Task C1)의
 * ReceptionWriteInput과 1:1 대응. lotNo는 evdm_Tr_TSIASCustRecv 트리거가
 * evdm_TSIASAssure(LotNo NOT NULL)에 그대로 복사하므로 필수(누락 시 트랜잭션 전체 실패).
 */
export type ReceptionSaveInput = {
  custSeq: number;
  ashClass: number;
  asmClass: number;
  aslClass: number;
  recvDate: string;
  recvTime: string;
  recvDeptSeq: number;
  recvEmpSeq: number;
  reqDate: string;
  reqTime: string;
  reqName: string;
  reqCall: string;
  deptSeq: number;
  empSeq: number;
  chargeType: number;
  itemSeq: number;
  serialNo: string;
  asState: string;
  bizUnit: number;
  lotNo: string;
  remark?: string;
};

const saveResponseSchema = z.object({
  data: z.object({
    recvSeq: z.number(),
    recvNo: z.string(),
  }),
});

async function extractErrorMessage(response: Response): Promise<string> {
  if (response.status === 403) return "쓰기 비활성 — 이 화면은 현재 조회 전용입니다";
  const body: unknown = await response.json().catch(() => null);
  if (
    body !== null &&
    typeof body === "object" &&
    "message" in body &&
    typeof (body as { message: unknown }).message === "string"
  ) {
    return (body as { message: string }).message;
  }
  return `저장 실패 (HTTP ${response.status})`;
}

/**
 * 서비스접수 저장 — 화면별 쓰기 게이트(SVC_WRITE_ENABLED_RECEPTION, 백엔드 Task E1)가 OFF인
 * 동안은 항상 403이 온다. 게이트가 열리면(별도 태스크 E2) 정상적으로 recvSeq/recvNo를 반환한다.
 * userSeq(감사 귀속, E2 개방 전 수정 FIX2) — page.tsx가 세션에서 읽어 Client → 여기까지
 * 내려온다.
 *
 * ⚠ 총괄 9회차(R-26)로 갱신 — ":3003은 무인증(LAN 신뢰)"은 더 이상 사실이 아니다.
 *   이 엔드포인트에 PopSessionGuard가 붙어 방어 순서가 인증(401) → 게이트(403) → payload(400)로
 *   바뀐다. apiUrl()이 절대 URL이라 교차 출처이므로 `credentials: "include"`가 없으면
 *   pop_sess 쿠키가 안 실려 401로 죽는다.
 *   ※ body의 userSeq는 감사 위조 여지가 남아 있다(세션 유도로의 전환은 별도 태스크 —
 *     item-category만 9회차 범위였다).
 */
export async function saveReception(
  payload: ReceptionSaveInput,
  userSeq: number,
  apiBase: string | null = null,
): Promise<{ recvSeq: number; recvNo: string }> {
  const response = await fetch(`${apiUrl(apiBase)}/api/svc/reception/save`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include", // pop_sess 쿠키 전송 → PopSessionGuard 통과 (교차 출처 필수)
    body: JSON.stringify({ ...payload, userSeq }),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(await extractErrorMessage(response));
  }
  const body: unknown = await response.json();
  return saveResponseSchema.parse(body).data;
}
