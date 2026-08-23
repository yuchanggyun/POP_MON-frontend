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
  // ── 선택(백엔드 ReceptionWriteInput 낙관필드와 1:1 — 운영 Save SP INSERT 실측 필드만) ──
  recvName?: string; // 접수명 — ★충실도 대조(2026-08-23)로 발견된 타입 누락 보강
  address?: string; // 주소(→Addr)
  pjtSeq?: number;
  delvConditionCd?: number;
  finishExpDate?: string;
  smExpKind?: number;
  toolSeq?: number;
  dvPlaceSeq?: number;
  // 추가정보(호기/사양) — DataBlock1 경유 저장(R3)
  suffName?: string;
  hogi?: string;
  workOilCapa1?: number;
  workOilCapa2?: number;
  workPress?: number;
  accGasPress?: number;
  bhCasPress1?: number;
  bhCasPress2?: number;
  reliefPress?: number;
  useTime?: string;
  zipCD?: string;
  // 마스터 확장(R5) — 메모/신품교체/작업점·접수형태·보증형태/일자/원천연결
  asCheck?: string;
  researchComment?: string;
  qcComment?: string;
  branchComment?: string;
  confComment?: string;
  workProcAreaCd?: number;
  asProcCd?: number;
  umGuarantType?: number;
  buyerSellDate?: string;
  failDate?: string;
  claimedDate?: string;
  buyerCustSeq?: number;
  inOutType?: number;
  sourceKeySeq?: number;
  sourceKeySerl?: number;
  // ── U/D 확장(백엔드 실측 계약과 1:1) ──
  /** 'A'(기본)=신규 / 'U'=수정(recvSeq·recvNo 필수) / 'D'=삭제(recvSeq 필수) */
  workingTag?: "A" | "U" | "D";
  recvSeq?: number;
  recvNo?: string;
};

/**
 * 판매이력 탭 조회 — 백엔드 GET /api/svc/reception/sales-history
 * (원 SP evdm_SSIASCustRecvItemSalesQuery, DML-0 실측·조회 전용).
 * ⚠ 원 SP 가 SerialNo/LotNo 를 원문 LIKE·BizUnit 등치로 쓰므로 마스터 실값을 그대로 보낸다.
 *   bizUnit 미지정이면 백엔드가 죽은 조회(0행 확정)를 막으려 빈 배열을 반환한다.
 */
export const salesHistoryRowSchema = z
  .object({
    InvoiceSeq: numN,
    InOutDate: strN,
    SMInOutTypeName: strN,
    SMInOutType: numN,
    InOutNo: strN,
    UMOutKindName: strN,
    UMOutKind: numN,
    Spec: strN, // 원 SP 가 LotNo 를 Spec 별칭으로 출력
    SerialNo: strN,
    CustSeq: numN,
    CustName: strN,
  })
  .passthrough();
export type SalesHistoryRow = z.infer<typeof salesHistoryRowSchema>;

const salesHistoryResponseSchema = z.object({
  data: z.array(salesHistoryRowSchema).catch([]),
});

export async function fetchSalesHistory(
  params: { custSeq: number; serialNo: string; lotNo: string; bizUnit: number },
  apiBase: string | null = null,
): Promise<SalesHistoryRow[]> {
  const qs = new URLSearchParams({
    custSeq: String(params.custSeq),
    serialNo: params.serialNo,
    lotNo: params.lotNo,
    bizUnit: String(params.bizUnit),
  });
  const response = await fetch(
    `${apiUrl(apiBase)}/api/svc/reception/sales-history?${qs.toString()}`,
    { cache: "no-store" },
  );
  if (!response.ok) throw new Error(`판매이력 조회 실패 (HTTP ${response.status})`);
  const body: unknown = await response.json();
  return salesHistoryResponseSchema.parse(body).data;
}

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

/**
 * 서비스접수 삭제(WorkingTag='D') — 키 봉투만 전송. 연결 처리/정비지시가 있으면 원 Check 가
 * 차단한다("AS처리으로 진행된 데이터는 삭제할 수 없습니다" — dev71 실증). 보증행·업무일지는
 * 원화면도 지우지 않으므로 잔존이 정상.
 */
export async function deleteReception(
  recvSeq: number,
  userSeq: number,
  apiBase: string | null = null,
): Promise<void> {
  const response = await fetch(`${apiUrl(apiBase)}/api/svc/reception/save`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ workingTag: "D", recvSeq, userSeq }),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(await extractErrorMessage(response));
  }
}
