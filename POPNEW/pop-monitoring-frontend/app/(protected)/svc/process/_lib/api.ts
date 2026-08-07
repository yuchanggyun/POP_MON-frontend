// app/(protected)/svc/process/_lib/api.ts
// 서비스처리(2000042) 저장 클라이언트 — P5. 백엔드 ProcessWriteInput 과 1:1.
// POST /api/svc/process/save — 방어 순서: 인증(401, pop_sess 쿠키) → 게이트(403,
// SVC_WRITE_ENABLED_PROCESS 기본 차단) → payload(400). 게이트 OFF 동안 403 이 정상.
import { z } from "zod";

export type ProcessItemRowInput = {
  costType: number;
  itemSeq: number;
  unitSeq: number;
  qty: number;
  chargeType: number;
  currSeq: number;
  price: number;
  curAmt: number;
  curVat: number;
  totalAmt: number;
  vatRate: number;
  isInclusedVAT: number;
  umOutType?: number;
  cctrSeq?: number;
};

export type ProcessBuyRowInput = ProcessItemRowInput & { custSeq: number };

export type ProcessWorkRowInput = {
  workEmpSeq: number;
  // ⚠ 원 컬럼명 기준(백엔드 계약) — 원화면 시트 메타의 필드↔라벨 역전 때문에
  //   To=작업시작(라벨)/Fr=작업종료(라벨)다. 매핑 근거는 WorkTimeGrid/write repo 주석.
  workDateTo: string;
  workDateFr: string;
  workTimeTo: string;
  workTimeFr: string;
  manWork: number;
  manWorkUnit: number;
  itemSeq?: number;
  remark?: string;
};

export type ProcessQcRowInput = {
  isFin: number;
  qcCustSeq: number;
  wergAmt?: number;
  lossCost?: number;
  expectedLossAmt?: number;
  claimType?: string;
  claimContents?: string;
  causeType?: string;
  causeDeptSeq?: number;
  cause?: string;
};

export type ProcessSaveInput = {
  custSeq: number;
  recvSeq: number;
  procState: number;
  procDate: string;
  procTitme: string;
  procDeptSeq: number;
  procEmpSeq: number;
  itemSeq: number;
  serialNo: string;
  ashClass: number;
  asmClass: number;
  aslClass: number;
  errHClass: number;
  errMClass: number;
  errLClass: number;
  asState: string;
  asCause: string;
  asMeasure: string;
  asWorkList: string;
  pjtSeq?: number;
  remark?: string;
  lotNo?: string;
  asCheck?: string;
  repairTime?: number;
  invoiceNoCom?: string;
  partsShipDate?: string;
  asProcCd?: number;
  materials?: ProcessItemRowInput[];
  expenses?: ProcessItemRowInput[];
  works?: ProcessWorkRowInput[];
  buys?: ProcessBuyRowInput[];
  qcs?: ProcessQcRowInput[];
};

const saveResponseSchema = z.object({
  data: z.object({
    procSeq: z.number(),
    procNo: z.string(),
  }),
});

function apiUrl(apiBase: string | null): string {
  return apiBase || process.env.NEXT_PUBLIC_API_URL || "";
}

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
 * 서비스처리 저장 — 6체인·12SP EXEC 위임(백엔드 write repo). 🔴결재확정 연쇄
 * (_TSIASCustProc_Confirm 1행) 포함 — 게이트 개방은 NET-ZERO + 사장 확인 별도.
 */
export async function saveProcess(
  payload: ProcessSaveInput,
  userSeq: number,
  apiBase: string | null = null,
): Promise<{ procSeq: number; procNo: string }> {
  const response = await fetch(`${apiUrl(apiBase)}/api/svc/process/save`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include", // pop_sess 쿠키(교차 출처) — PopSessionGuard 통과 필수
    body: JSON.stringify({ ...payload, userSeq }),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(await extractErrorMessage(response));
  }
  const body: unknown = await response.json();
  return saveResponseSchema.parse(body).data;
}
