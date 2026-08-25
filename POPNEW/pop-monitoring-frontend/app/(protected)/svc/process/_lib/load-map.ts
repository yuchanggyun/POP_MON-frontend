// app/(protected)/svc/process/_lib/load-map.ts
// 서비스처리 수정 로드 매핑(순수 함수) — GET /api/svc/process 응답(원본 PascalCase)을
// 폼/그리드 상태로 변환하고, U 저장 시 행별 A/U/D 태깅을 만든다.
//
// 원 계약 실측(측정: ERP-DB-MAIN / EVDM · 2026-08-25 · READ-ONLY):
// - 일자류 nchar(8) 'YYYYMMDD' / 시간류 nchar(4) 'HHMM' — 폼은 date/time input 이라 변환.
// - IsInclusedVAT 는 nchar(1) '0'/'1' **문자열**(svc 공통 함정 — 숫자 오인 금지).
// - InvoiceNoCom nchar(20) 등 nchar 는 공백 패딩 — trimEnd 필수(db-safety 규칙).
//   단 메모류(nvarchar(max))·Remark·ProcPhoto 는 재저장 패스스루 대상이라 원문 그대로(무가공).
// - 탭 분배: CostType=8907001(부품비)=투입자재(Q1) / 그 외=부대비매출(Q2) — 입력 당시 탭과
//   무관하게 재조회 시 CostType 기준 재분배(원화면 동일).
// - QC 행: 품목행 LEFT JOIN — ProcQcSeq 비-NULL 행만 기존 QC 행이다. U/D 는
//   ProcSeq+ProcQcSeq+ProcItemSeq 3키 조인이라 procItemSeq 패스스루 필수(누락=조용한 no-op).
import type { MaterialRow } from "../_components/MaterialGrid";
import type { ExpenseRow } from "../_components/ExpenseGrid";
import type { WorkTimeRow } from "../_components/WorkTimeGrid";
import type { QcRow } from "../_components/QcGrid";
import type {
  ProcessItemLoad,
  ProcessMasterLoad,
  ProcessQcLoad,
  ProcessWorkLoad,
} from "./api";

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
/** 표시/입력용 문자열 — nchar 공백 패딩 제거 */
const str = (v: unknown): string => (v === null || v === undefined ? "" : String(v).trimEnd());
/** 재저장 패스스루용 — 원문 그대로(트림 금지: 값 변조 방지) */
const raw = (v: unknown): string => (v === null || v === undefined ? "" : String(v));
/** decimal → 입력칸 문자열('3.00000'→'3'). null/빈값은 '' */
const dec = (v: unknown): string => {
  if (v === null || v === undefined || v === "") return "";
  const n = Number(v);
  return Number.isFinite(n) ? String(n) : "";
};
/** 'YYYYMMDD' → 'YYYY-MM-DD' (date input). 패딩/빈값/1900 센티널은 '' */
export const isoDate = (v: unknown): string => {
  const t = str(v);
  if (!/^\d{8}$/.test(t)) return "";
  const iso = `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}`;
  return iso === "1900-01-01" ? "" : iso;
};
/** 'HHMM' → 'HH:MM' (time input) */
export const isoTime = (v: unknown): string => {
  const t = str(v);
  return /^\d{4}$/.test(t) ? `${t.slice(0, 2)}:${t.slice(2, 4)}` : "";
};
/** nchar(1) '0'/'1' (또는 관용적으로 숫자 1) → boolean */
export const vatFlag = (v: unknown): boolean => str(v) === "1" || v === 1;

let loadRid = 0;
const rid = (prefix: string): string => {
  loadRid += 1;
  return `load-${prefix}-${loadRid}`;
};

/** U 저장 패스스루(폼에 입력 UI 가 없지만 Save SP U 분기가 무조건 덮어쓰는 필드) */
export interface ProcessEditPassthrough {
  remark: string;
  procPhoto: string;
  fileSeq: number;
}

/** ProcessMasterForm 의 폼 상태와 1:1(폼 쪽 인터페이스와 동일 키 — 타입 순환을 피해 여기 정의) */
export interface ProcessFormInit {
  procSeq: number;
  procNo: string;
  recvSeq: string;
  recvNo: string;
  cust: { seq: number; name: string };
  procState: { seq: number; name: string };
  procDept: { seq: number; name: string };
  procEmp: { seq: number; name: string };
  item: { seq: number; name: string };
  itemNo: string;
  spec: string;
  project: { seq: number; name: string };
  asProc: { seq: number; name: string };
  ashClass: { seq: number; name: string };
  asmClass: { seq: number; name: string };
  aslClass: { seq: number; name: string };
  errHClass: { seq: number; name: string };
  errMClass: { seq: number; name: string };
  errLClass: { seq: number; name: string };
  procDate: string;
  procTitme: string;
  recvDate: string;
  recvTime: string;
  reqDate: string;
  reqTime: string;
  partsShipDate: string;
  serialNo: string;
  lotNo: string;
  recvName: string;
  owner: string;
  reqName: string;
  reqCall: string;
  repairTime: string;
  invoiceNoCom: string;
  cfmCode: string;
  inOutNo: string;
  inOutSeq: string;
  asCheck: string;
  asState: string;
  asCause: string;
  asMeasure: string;
  asWorkList: string;
}

export interface ProcessEditInitial {
  form: ProcessFormInit;
  passthrough: ProcessEditPassthrough;
  workTimeRows: WorkTimeRow[];
  materialRows: MaterialRow[];
  expSalesRows: ExpenseRow[];
  expPurchaseRows: ExpenseRow[];
  qcRows: QcRow[];
}

export function formFromProcessMaster(m: ProcessMasterLoad): ProcessFormInit {
  return {
    procSeq: num(m.ProcSeq),
    procNo: str(m.ProcNo),
    recvSeq: num(m.RecvSeq) > 0 ? String(num(m.RecvSeq)) : "",
    recvNo: str(m.RecvNo),
    cust: { seq: num(m.CustSeq), name: str(m.CustName) },
    procState: { seq: num(m.ProcState), name: "" },
    procDept: { seq: num(m.ProcDeptSeq), name: str(m.ProcDeptName) },
    procEmp: { seq: num(m.ProcEmpSeq), name: str(m.ProcEmpName) },
    item: { seq: num(m.ItemSeq), name: str(m.ItemName) },
    itemNo: str(m.ItemNo),
    spec: str(m.Spec),
    project: { seq: num(m.PJTSeq), name: str(m.PJTName) },
    asProc: { seq: num(m.ASProcCd), name: "" },
    ashClass: { seq: num(m.ASHClass), name: "" },
    asmClass: { seq: num(m.ASMClass), name: "" },
    aslClass: { seq: num(m.ASLClass), name: "" },
    errHClass: { seq: num(m.ErrHClass), name: "" },
    errMClass: { seq: num(m.ErrMClass), name: "" },
    errLClass: { seq: num(m.ErrLClass), name: "" },
    procDate: isoDate(m.ProcDate),
    procTitme: isoTime(m.ProcTitme),
    recvDate: isoDate(m.RecvDate),
    recvTime: isoTime(m.RecvTime),
    reqDate: isoDate(m.ReqDate),
    reqTime: isoTime(m.ReqTime),
    partsShipDate: isoDate(m.PartsShipDate),
    serialNo: str(m.SerialNo),
    lotNo: str(m.LotNo),
    recvName: str(m.RecvName),
    // 대표자(Owner)는 원 마스터 조회 SP 가 반환하지 않는다 — 원화면과 동일하게 빈값 유지
    owner: "",
    reqName: str(m.ReqName),
    reqCall: str(m.ReqCall),
    repairTime: dec(m.RepairTime),
    invoiceNoCom: str(m.InvoiceNoCom), // nchar(20) 패딩 제거
    cfmCode: str(m.CfmCode),
    // 기타출고 연동(InOutSeq/InOutNo)은 _SCOMProgressTracking 체인 미이식(조회 전용 표시) — 빈값
    inOutNo: "",
    inOutSeq: "0",
    asCheck: raw(m.ASCheck), // 접수 확장(X.ASCheck) 표시 — 처리 저장 계약엔 없음(무해 패스)
    asState: raw(m.ASState),
    asCause: raw(m.ASCause),
    asMeasure: raw(m.ASMeasure),
    asWorkList: raw(m.ASWorkList),
  };
}

export function passthroughFromMaster(m: ProcessMasterLoad): ProcessEditPassthrough {
  return {
    remark: raw(m.Remark),
    procPhoto: raw(m.ProcPhoto),
    fileSeq: num(m.FileSeq),
  };
}

function itemRowCore(r: ProcessItemLoad) {
  return {
    rowSeq: num(r.ProcItemSeq),
    itemSeq: num(r.ItemSeq),
    itemName: str(r.ItemName),
    itemNo: str(r.ItemNo),
    unitSeq: num(r.UnitSeq),
    unitName: str(r.UnitName),
    chargeTypeSeq: num(r.ChargeType),
    chargeTypeName: str(r.ChargeTypeName),
    currSeq: num(r.CurrSeq),
    currName: str(r.CurrName),
    costTypeSeq: num(r.CostType),
    costTypeName: str(r.CostTypeName),
    cctrSeq: num(r.CCtrSeq),
    cctrName: str(r.CCtrName),
    umOutTypeSeq: num(r.UMOutType),
    umOutTypeName: str(r.UMOutTypeName),
    qty: dec(r.Qty),
    price: dec(r.Price),
    isInclusedVAT: vatFlag(r.IsInclusedVAT),
    vatRate: dec(r.VATRate),
    curAmt: dec(r.CurAmt),
    curVat: dec(r.CurVat),
    totalAmt: dec(r.TotalAmt),
  };
}

/** 투입자재(Q1) — WHSeq 는 조회 SP 미반환·저장 계약에도 없음(UI 스테이징 전용) → 빈값 */
export function materialRowsFromLoad(rows: ProcessItemLoad[]): MaterialRow[] {
  return rows.map((r) => ({
    _rid: rid("mat"),
    ...itemRowCore(r),
    whSeq: 0,
    whName: "",
  }));
}

/** 부대비매출(Q2)/부대비매입 — 매입은 행 거래처(CustSeq, ISNULL 0 = 원화면 실태) 포함 */
export function expenseRowsFromLoad(
  rows: ProcessItemLoad[],
  kind: "sales" | "purchase",
): ExpenseRow[] {
  return rows.map((r) => ({
    _rid: rid(kind === "sales" ? "exp" : "buy"),
    ...itemRowCore(r),
    custSeq: kind === "purchase" ? num(r.CustSeq) : 0,
    custName: kind === "purchase" ? str(r.CustName) : "",
  }));
}

/** 작업시간 — ⚠라벨↔필드 역전(원화면 실측): WorkDateTo=작업시작일 라벨 → workStartDate */
export function workRowsFromLoad(rows: ProcessWorkLoad[]): WorkTimeRow[] {
  return rows.map((r) => ({
    _rid: rid("work"),
    rowSeq: num(r.ProcWorkSeq),
    workEmpSeq: num(r.WorkEmpSeq),
    workEmpName: str(r.WorkEmpName),
    workStartDate: isoDate(r.WorkDateTo),
    workEndDate: isoDate(r.WorkDateFr),
    workStartTime: isoTime(r.WorkTimeTo),
    workEndTime: isoTime(r.WorkTimeFr),
    manWork: dec(r.ManWork),
    manWorkUnitSeq: num(r.ManWorkUnit),
    manWorkUnitName: str(r.ManWorkUnitName),
    workItemSeq: num(r.ItemSeq),
    workItemName: str(r.ItemName),
    workItemNo: str(r.ItemNo),
    remark: raw(r.Remark),
  }));
}

/** 품질관리 — ProcQcSeq 비-NULL 행만(기존 QC 행). procItemSeq/qcItemSeq 는 U/D 3키 패스스루. */
export function qcRowsFromLoad(rows: ProcessQcLoad[]): QcRow[] {
  return rows
    .filter((r) => r.ProcQcSeq !== null && r.ProcQcSeq !== undefined)
    .map((r) => ({
      _rid: rid("qc"),
      rowSeq: num(r.ProcQcSeq),
      procItemSeq: r.ProcItemSeq !== null && r.ProcItemSeq !== undefined ? num(r.ProcItemSeq) : undefined,
      qcItemSeq: num(r.ItemSeq) > 0 ? num(r.ItemSeq) : undefined,
      isFinSeq: num(r.IsFin),
      isFinName: str(r.IsFinName),
      qcCustSeq: num(r.QCCustSeq),
      qcCustName: str(r.QCCustName),
      wergAmt: dec(r.WergAmt),
      lossCost: dec(r.LossCost),
      // 파생 표시(품목행 TotalAmt — 실컬럼 아님·저장도 안 됨, 원화면 동일)
      expectedLossAmt: dec(r.ExpectedLossAmt),
      claimType: raw(r.ClaimType),
      claimContents: raw(r.ClaimContents),
      causeType: raw(r.CauseType),
      causeDeptSeq: num(r.CauseDeptSeq),
      causeDeptName: str(r.CauseDeptName),
      cause: raw(r.Cause),
    }));
}

// ── U 저장 행 태깅 — 현재 그리드 vs 로드 스냅샷 비교로 A/U/D 를 만든다 ──
export interface RowTag {
  workingTag: "A" | "U" | "D";
  rowSeq: number;
}

/** 신규 행 키 할당기 — 기존 최대 키 다음부터 1씩 증가(투입자재+부대비매출은 통합 공간이라
 * 두 그리드가 같은 할당기를 공유해야 PK 충돌이 없다). */
export function makeSeqAllocator(existingSeqs: number[]): () => number {
  let next = existingSeqs.reduce((a, b) => (b > a ? b : a), 0);
  return () => {
    next += 1;
    return next;
  };
}

/**
 * U 저장 행 태깅: 현재 행(rowSeq 있음)=U / 현재 행(rowSeq 없음)=A(할당) /
 * 스냅샷에만 있는 rowSeq=D(스냅샷 데이터로 재구성 — 자식 Save 의 D 분기가 키로 삭제).
 */
export function tagRowsForUpdate<T>(
  current: (T & { rowSeq?: number })[],
  original: (T & { rowSeq: number })[],
  alloc: () => number,
): (T & RowTag)[] {
  const tagged = current.map((r) =>
    r.rowSeq !== undefined && r.rowSeq > 0
      ? { ...r, workingTag: "U" as const, rowSeq: r.rowSeq }
      : { ...r, workingTag: "A" as const, rowSeq: alloc() },
  );
  const liveSeqs = new Set(
    current.map((r) => r.rowSeq).filter((v): v is number => v !== undefined && v > 0),
  );
  const deleted = original
    .filter((r) => !liveSeqs.has(r.rowSeq))
    .map((r) => ({ ...r, workingTag: "D" as const }));
  return [...tagged, ...deleted];
}
