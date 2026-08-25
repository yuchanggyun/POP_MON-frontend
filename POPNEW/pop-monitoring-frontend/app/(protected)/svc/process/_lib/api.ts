// app/(protected)/svc/process/_lib/api.ts
// 서비스처리(2000042) 저장 클라이언트 — P5. 백엔드 ProcessWriteInput 과 1:1.
// POST /api/svc/process/save — 방어 순서: 인증(401, pop_sess 쿠키) → 게이트(403,
// SVC_WRITE_ENABLED_PROCESS 기본 차단) → payload(400). 게이트 OFF 동안 403 이 정상.
import { z } from "zod";

/** U 모드 행 태그 — 백엔드 GridRowTag 와 1:1. U 저장에서는 모든 행에 rowSeq(양수) 필수. */
export type GridRowTagInput = {
  workingTag?: "A" | "U" | "D";
  rowSeq?: number;
};

export type ProcessItemRowInput = GridRowTagInput & {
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

export type ProcessWorkRowInput = GridRowTagInput & {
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

export type ProcessQcRowInput = GridRowTagInput & {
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
  /** ★U/D 필수 — QcSave 의 U/D 는 ProcSeq+ProcQcSeq+ProcItemSeq 3키 조인(실측, 누락=조용한 no-op) */
  procItemSeq?: number;
  itemSeq?: number;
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
  // ── U 패스스루(백엔드 계약 1:1) — Save SP U 분기가 XML 값으로 무조건 덮어쓰는 필드(실측).
  //    조회 로드값을 그대로 되실어야 기존 값(Remark/ProcPhoto/FileSeq)이 소실되지 않는다.
  //    (remark 는 위 기존 선택 필드를 그대로 쓴다)
  procPhoto?: string;
  fileSeq?: number;
  // ── U/D 확장(백엔드 실측 계약과 1:1) ──
  /** 'A'(기본)=신규 / 'U'=수정(procSeq·procNo 필수) / 'D'=삭제(procSeq 필수) */
  workingTag?: "A" | "U" | "D";
  procSeq?: number;
  procNo?: string;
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

// ── 수정 로드(단건 상세) — GET /api/svc/process?procSeq=N ──
// 백엔드: 마스터 포트-SELECT(원 SP evdm_SSIASCustProcQuery2 의 isprog UPDATE 부작용 회피) +
// 그리드 5종 EXEC(DML-0 실측). 원본 PascalCase 컬럼을 그대로 통과시킨다(reception 관례).
// zod 는 복원 패턴(nullable 관용) — 클라 parse throw 로 "빈 조회" 오진하는 실사고 재발 방지.
const strN = z.string().nullable().optional();
const numN = z.union([z.string(), z.number()]).nullable().optional();

export const processMasterSchema = z
  .object({
    ProcSeq: numN,
    ProcNo: strN,
    CustSeq: numN,
    RecvSeq: numN,
    ProcState: numN,
    ProcDate: strN,
    ProcTitme: strN,
    ProcDeptSeq: numN,
    ProcEmpSeq: numN,
    PJTSeq: numN,
    ItemSeq: numN,
    SerialNo: strN,
    ASHClass: numN,
    ASMClass: numN,
    ASLClass: numN,
    ErrHClass: numN,
    ErrMClass: numN,
    ErrLClass: numN,
    Remark: strN,
    ASState: strN,
    ASCause: strN,
    ASMeasure: strN,
    ASWorkList: strN,
    LotNo: strN,
    ProcPhoto: strN,
    FileSeq: numN,
    RepairTime: numN,
    InvoiceNoCom: strN,
    PartsShipDate: strN,
    ASProcCd: numN,
    CustName: strN,
    ProcDeptName: strN,
    ProcEmpName: strN,
    PJTName: strN,
    ItemName: strN,
    ItemNo: strN,
    Spec: strN,
    RecvNo: strN,
    RecvName: strN,
    RecvDate: strN,
    RecvTime: strN,
    ReqDate: strN,
    ReqTime: strN,
    ReqName: strN,
    ReqCall: strN,
    ASCheck: strN,
    CfmCode: strN,
  })
  .passthrough();
export type ProcessMasterLoad = z.infer<typeof processMasterSchema>;

/** 투입자재(Q1)/부대비매출(Q2)/부대비매입 공통 행 — 원 SP 출력 컬럼(매입은 +CustSeq/CustName/SlipSeq) */
export const processItemLoadSchema = z
  .object({
    ProcSeq: numN,
    ProcItemSeq: numN,
    CostType: numN,
    ItemSeq: numN,
    UnitSeq: numN,
    Qty: numN,
    ChargeType: numN,
    CurrSeq: numN,
    Price: numN,
    CurAmt: numN,
    CurVat: numN,
    TotalAmt: numN,
    UMOutType: numN,
    IsInclusedVAT: numN, // ⚠ nchar(1) — '0'/'1' 문자열(실측)
    CostTypeName: strN,
    UnitName: strN,
    ChargeTypeName: strN,
    CurrName: strN,
    UMOutTypeName: strN,
    ItemName: strN,
    ItemNo: strN,
    CCtrSeq: numN,
    CCtrName: strN,
    VATRate: numN,
    CustSeq: numN, // 매입 전용
    CustName: strN, // 매입 전용
  })
  .passthrough();
export type ProcessItemLoad = z.infer<typeof processItemLoadSchema>;

export const processWorkLoadSchema = z
  .object({
    ProcSeq: numN,
    ProcWorkSeq: numN,
    WorkEmpSeq: numN,
    WorkDateTo: strN, // ⚠ 라벨 역전 — 작업시작일(원 컬럼명 기준)
    WorkDateFr: strN,
    WorkTimeTo: strN,
    WorkTimeFr: strN,
    ManWork: numN,
    ManWorkUnit: numN,
    Remark: strN,
    WorkEmpName: strN,
    ManWorkUnitName: strN,
    ItemSeq: numN, // 작업명(ExtraData)
    ItemNo: strN,
    ItemName: strN,
  })
  .passthrough();
export type ProcessWorkLoad = z.infer<typeof processWorkLoadSchema>;

/** 품질관리 — 행 = 품목행 LEFT JOIN QC(미등록 행은 ProcQcSeq null). ExpectedLossAmt 는
 * 품목행 TotalAmt 파생 표시(실컬럼 아님·QcSave 도 저장 안 함 — 원화면 동일). */
export const processQcLoadSchema = z
  .object({
    ItemSeq: numN,
    ItemName: strN,
    ItemNo: strN,
    ProcItemSeq: numN,
    ProcSeq: numN,
    ProcQcSeq: numN,
    IsFin: numN,
    WergAmt: numN,
    LossCost: numN,
    QCCustSeq: numN,
    ClaimType: strN,
    ClaimContents: strN,
    CauseType: strN,
    Cause: strN,
    QCCustName: strN,
    IsFinName: strN,
    CauseDeptName: strN,
    CauseDeptSeq: numN,
    ExpectedLossAmt: numN,
  })
  .passthrough();
export type ProcessQcLoad = z.infer<typeof processQcLoadSchema>;

const detailResponseSchema = z.object({
  data: z.object({
    master: processMasterSchema.nullable(),
    materials: z.array(processItemLoadSchema).catch([]),
    expenses: z.array(processItemLoadSchema).catch([]),
    works: z.array(processWorkLoadSchema).catch([]),
    buys: z.array(processItemLoadSchema).catch([]),
    qcs: z.array(processQcLoadSchema).catch([]),
  }),
});
export type ProcessDetail = z.infer<typeof detailResponseSchema>["data"];

/**
 * 서비스처리 단건 상세(수정 로드) — ProcSeq 정확 일치. 탭 분배는 원화면 계약 그대로
 * CostType=8907001(부품비)→투입자재 / 그 외→부대비매출 (입력 당시 탭과 무관하게 재분배).
 */
export async function fetchProcessDetail(
  procSeq: string,
  apiBase: string | null = null,
): Promise<ProcessDetail> {
  const qs = new URLSearchParams();
  if (procSeq.trim()) qs.set("procSeq", procSeq.trim());
  const response = await fetch(
    `${apiUrl(apiBase)}/api/svc/process${qs.toString() ? `?${qs.toString()}` : ""}`,
    { cache: "no-store" },
  );
  if (!response.ok) throw new Error(`조회 실패 (HTTP ${response.status})`);
  const body: unknown = await response.json();
  return detailResponseSchema.parse(body).data;
}

/**
 * 서비스처리 삭제(WorkingTag='D') — 헤더 체인만 실행(원화면 Del 스텝 실측). Save D 분기가
 * 자식(작업/자재/매입)을 일괄 삭제하고 Qc 는 잔존(원화면 동일). 결재확정행은 ConfirmDelete 가
 * 지우고 ConfirmCreate 는 D 조기 RETURN.
 */
export async function deleteProcess(
  procSeq: number,
  userSeq: number,
  apiBase: string | null = null,
): Promise<void> {
  const response = await fetch(`${apiUrl(apiBase)}/api/svc/process/save`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ workingTag: "D", procSeq, userSeq }),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(await extractErrorMessage(response));
  }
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
