"use client";
// app/(protected)/svc/process/_components/ProcessMasterForm.tsx
// 서비스처리(2000042 FrmSIASCustProc_evdm) 마스터 폼 — P1(마스터폼 + 메모탭 5 + 코드값 배선).
//
// 근거: 운영 `_TCAPgmControls`(PgmSeq=2000042, 92컨트롤) 전수 실측
//   (측정: ERP-DB-MAIN / EVDMCommon · 2026-08-06 09:55 · READ-ONLY). 코드값 매핑:
//   - 거래처 CodeHelp 17001 → lookup cust / 처리부서 10010 → dept / 처리사원 10009 → emp
//   - 품명 18001(→품번/규격 연동, 원화면의 품번 18002/규격 18003 진입점은 동일 SP의
//     DefQueryOption 차이라 품명 검색 하나로 재현) / 프로젝트 70001 → project
//   - 처리상태 = UMinor 8905 콤보 / 유무상(ASProcCd) = UMinor 2000023 콤보
//   - AS 대/중/소 = 종속(대 10010 → 중 89017 → 소 89018, DependentCombo 재사용)
//   - ★에러 대/중/소 = **독립** UMinor 콤보 10013/10014/10015 — 화면 메타 실측으로
//     ErrM/ErrL 은 `EVDM_SCACodeHelpUMinor`(Param1=MajorSeq 만 사용, 상위 종속 파라미터
//     없음·DML-0)이므로 종속콤보가 아니라 CodeCombo 로 재현한다(설계 §3.3 '종속' 표기 정정).
//     ErrHClass MajorSeq=10013 도 화면 메타로 확정(설계의 '미확정—표본0' 해소).
//   - 메모탭 5(t=19): 점검내용 ASCheck / AS현상 ASState / 원인 ASCause / 대책 ASMeasure /
//     작업내용 ASWorkList — ReceptionMemoTabs(범용 탭 컴포넌트) 재사용.
//
// ⚠ 범위 경계
//   - 하단 탭 10(작업시간 SS1/투입자재 SS2/부대비매출 SS3/정비지시내역 SS4/수금예정 SS5/
//     사진정보/부대비매입 SS6/품질관리 SS7/파일업로드/접수_파일)은 P2~P4 — 자리만 둔다.
//   - 저장 다단 체인(ItemCheck→ItemSave→Check→Save, sp_getapplock)은 P5 — 저장 버튼 자리만.
//   - 버튼 3종(이전내역 복사/이동요청자재 가져오기/가용재고)은 원화면 Lua/점프 로직 —
//     계약 미확정이라 비활성 자리만(추측 배선 금지).
//   - 접수 연결(RecvSeq 로 접수 정보 로드)은 조회 SP 계약 확정 후(P5 전 discovery) 배선.
import { useEffect, useState } from "react";
import CodeHelpInput from "../../_components/lookup/CodeHelpInput";
import CodeCombo from "../../_components/lookup/CodeCombo";
import DependentCombo from "../../_components/lookup/DependentCombo";
import ReceptionMemoTabs, { type MemoTab } from "../../reception/_components/ReceptionMemoTabs";
import WorkTimeGrid, { type WorkTimeRow } from "./WorkTimeGrid";
import MaterialGrid, { type MaterialRow } from "./MaterialGrid";
import ExpenseGrid, { type ExpenseRow } from "./ExpenseGrid";
import WorkOrderGrid, { type WorkOrderRow } from "./WorkOrderGrid";
import CollectPlanGrid, { type CollectPlanRow } from "./CollectPlanGrid";
import QcGrid, { type QcRow } from "./QcGrid";
import ProcessPhotoTab from "./ProcessPhotoTab";
import ProcessFileTab from "./ProcessFileTab";
import {
  deleteProcess,
  saveProcess,
  type ProcessBuyRowInput,
  type ProcessItemRowInput,
  type ProcessQcRowInput,
  type ProcessSaveInput,
  type ProcessWorkRowInput,
} from "../_lib/api";
import {
  makeSeqAllocator,
  tagRowsForUpdate,
  type ProcessEditInitial,
} from "../_lib/load-map";

type Code = { seq: number; name: string };
const EMPTY_CODE: Code = { seq: 0, name: "" };

interface ProcessForm {
  // 키(숨김) — 신규=0. ProcNo 는 채번 후 표시(RO).
  procSeq: number;
  procNo: string;
  // 접수 연결 — 원화면은 접수 기반으로 처리를 등록한다(RecvSeq 입력/점프).
  recvSeq: string;
  recvNo: string;
  // 코드값
  cust: Code;
  procState: Code; // UMinor 8905
  procDept: Code;
  procEmp: Code;
  item: Code;
  itemNo: string;
  spec: string;
  project: Code;
  asProc: Code; // 유무상 UMinor 2000023
  ashClass: Code;
  asmClass: Code;
  aslClass: Code;
  errHClass: Code; // UMinor 10013 (독립)
  errMClass: Code; // UMinor 10014 (독립)
  errLClass: Code; // UMinor 10015 (독립)
  // 일자/시간 — ProcTitme 는 원 컬럼명 오타 그대로(계약 보존)
  procDate: string;
  procTitme: string;
  recvDate: string;
  recvTime: string;
  reqDate: string;
  reqTime: string;
  partsShipDate: string;
  // 비-코드 스칼라
  serialNo: string;
  lotNo: string; // 기종
  recvName: string; // 접수명
  owner: string; // 대표자
  reqName: string;
  reqCall: string;
  repairTime: string; // 총정비시간(수치 입력)
  invoiceNoCom: string;
  cfmCode: string; // 결재문서상태(RO)
  inOutNo: string; // 기타출고번호(RO — 연동 표시)
  inOutSeq: string; // 기타출고코드(dv=0)
  // 메모탭 5 (DataBlock1)
  asCheck: string;
  asState: string;
  asCause: string;
  asMeasure: string;
  asWorkList: string;
}

const EMPTY_FORM: ProcessForm = {
  procSeq: 0,
  procNo: "",
  recvSeq: "",
  recvNo: "",
  cust: EMPTY_CODE,
  procState: EMPTY_CODE,
  procDept: EMPTY_CODE,
  procEmp: EMPTY_CODE,
  item: EMPTY_CODE,
  itemNo: "",
  spec: "",
  project: EMPTY_CODE,
  asProc: EMPTY_CODE,
  ashClass: EMPTY_CODE,
  asmClass: EMPTY_CODE,
  aslClass: EMPTY_CODE,
  errHClass: EMPTY_CODE,
  errMClass: EMPTY_CODE,
  errLClass: EMPTY_CODE,
  procDate: "",
  procTitme: "",
  recvDate: "",
  recvTime: "",
  reqDate: "",
  reqTime: "",
  partsShipDate: "",
  serialNo: "",
  lotNo: "",
  recvName: "",
  owner: "",
  reqName: "",
  reqCall: "",
  repairTime: "",
  invoiceNoCom: "",
  cfmCode: "",
  inOutNo: "",
  inOutSeq: "0",
  asCheck: "",
  asState: "",
  asCause: "",
  asMeasure: "",
  asWorkList: "",
};

// 메모탭 5 — 원화면 t=19 textarea 5종(컨트롤 실측 순서)
const PROCESS_MEMO_TABS: MemoTab[] = [
  { key: "asCheck", label: "점검내용" },
  { key: "asState", label: "AS현상" },
  { key: "asCause", label: "원인" },
  { key: "asMeasure", label: "대책" },
  { key: "asWorkList", label: "작업내용" },
];

// 하단 탭 10 — P2~P4 자리(원화면 탭 캡션 실측 순서)
const BOTTOM_TABS = [
  "작업시간",
  "투입자재",
  "부대비매출",
  "정비지시내역",
  "수금예정사항",
  "사진정보",
  "부대비매입",
  "품질관리",
  "파일업로드",
  "접수_파일",
] as const;

const LABEL_CLS = "text-[11px] font-bold text-[#5b6b7c]";
const INPUT_CLS =
  "h-[30px] rounded-[3px] border border-[#c3cedb] bg-white px-2 text-[13px] text-[#1c2b3a] outline-none focus:border-[#1e5fb4] focus:ring-2 focus:ring-[#1e5fb4]/15";
const RO_CLS =
  "h-[30px] rounded-[3px] border border-[#e1e7ee] bg-[#f5f7fa] px-2 text-[13px] text-[#5b6b7c]";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className={LABEL_CLS}>{label}</span>
      {children}
    </label>
  );
}

function todayIso(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

// ── 저장 페이로드 변환 (P5) — 원 SP 계약: 일자 'YYYYMMDD' / 시간 'HHMM' ──
const ymd = (v: string) => v.replaceAll("-", "");
const hm = (v: string) => v.replace(":", "").slice(0, 4);
const num = (v: string) => {
  const n = Number(v.trim());
  return Number.isFinite(n) ? n : 0;
};
const strOrUndef = (v: string): string | undefined => (v.trim() === "" ? undefined : v);

export default function ProcessMasterForm({
  userSeq,
  initial,
  onDeleted,
}: {
  userSeq: number;
  /** 수정 모드 — 조회 로드 결과(폼+그리드+패스스루). key 리마운트로 주입한다(Client). */
  initial?: ProcessEditInitial;
  onDeleted?: () => void;
}) {
  // 수정 모드 여부 — initial 이 있으면 U/D(로드된 procSeq/procNo 를 키로 쓴다)
  const isEdit = initial !== undefined;
  const [form, setForm] = useState<ProcessForm>(initial ? { ...initial.form } : EMPTY_FORM);
  const [bottomTab, setBottomTab] = useState<string>("작업시간");
  // P2~P3 편집그리드 — 마스터(DataBlock1)와 별개 DataBlock 이므로 독립 상태. 탭 전환에도 보존.
  const [workTimeRows, setWorkTimeRows] = useState<WorkTimeRow[]>(initial?.workTimeRows ?? []);
  const [materialRows, setMaterialRows] = useState<MaterialRow[]>(initial?.materialRows ?? []);
  const [expSalesRows, setExpSalesRows] = useState<ExpenseRow[]>(initial?.expSalesRows ?? []);
  const [expPurchaseRows, setExpPurchaseRows] = useState<ExpenseRow[]>(
    initial?.expPurchaseRows ?? [],
  );
  const [workOrderRows, setWorkOrderRows] = useState<WorkOrderRow[]>([]);
  const [collectPlanRows, setCollectPlanRows] = useState<CollectPlanRow[]>([]);
  const [qcRows, setQcRows] = useState<QcRow[]>(initial?.qcRows ?? []);
  // 저장 상태(P5) — 게이트 OFF 동안 403("쓰기 비활성")이 정상.
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState<string | null>(null);

  // ProcDate 당일 기본(원화면 DefaultValue='YMD') — hydration-safe: 마운트 후에만 주입.
  useEffect(() => {
    setForm((f) => (f.procSeq === 0 && f.procDate === "" ? { ...f, procDate: todayIso() } : f));
  }, []);

  const setStr =
    (key: keyof ProcessForm) => (e: React.ChangeEvent<HTMLInputElement>) => {
      const v = e.target.value;
      setForm((f) => ({ ...f, [key]: v }));
    };

  const setCode =
    (key: keyof ProcessForm) => (seq: number, name: string) => {
      setForm((f) => ({ ...f, [key]: { seq, name } }));
    };

  const onMemoChange = (key: string, value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  // 품목 선택 — 품번/규격 자동채움(원화면 18001/18002/18003 은 같은 SP 의 검색 진입점 차이)
  const onPickItem = (seq: number, name: string, extra?: Record<string, unknown>) => {
    const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
    setForm((f) => ({
      ...f,
      item: { seq, name },
      itemNo: str(extra?.ItemNo ?? extra?.itemNo),
      spec: str(extra?.Spec ?? extra?.spec),
    }));
  };

  // AS 대/중/소 종속 무결성(상위 변경 시 하위 초기화)
  const onPickAsh = (seq: number, name: string) =>
    setForm((f) => ({ ...f, ashClass: { seq, name }, asmClass: EMPTY_CODE, aslClass: EMPTY_CODE }));
  const onPickAsm = (seq: number, name: string) =>
    setForm((f) => ({ ...f, asmClass: { seq, name }, aslClass: EMPTY_CODE }));

  // ── 저장(P5) — 6체인·12SP는 백엔드 위임. 프론트는 검증→변환→POST. ──
  const buildPayload = (): { payload?: ProcessSaveInput; error?: string } => {
    const missing: string[] = [];
    const req = (ok: boolean, label: string) => {
      if (!ok) missing.push(label);
    };
    // 백엔드 REQUIRED_KEYS(19)와 1:1 — 라벨로 안내
    req(form.cust.seq > 0, "거래처");
    req(num(form.recvSeq) > 0, "접수내부순번(RecvSeq)");
    req(form.procState.seq > 0, "처리상태");
    req(form.procDate !== "", "처리일");
    req(form.procTitme !== "", "처리시간");
    req(form.procDept.seq > 0, "처리부서");
    req(form.procEmp.seq > 0, "처리사원");
    req(form.item.seq > 0, "품명");
    req(form.serialNo.trim() !== "", "호기");
    req(form.ashClass.seq > 0, "AS대분류");
    req(form.asmClass.seq > 0, "클레임유형(중)");
    req(form.aslClass.seq > 0, "클레임유형(소)");
    req(form.errHClass.seq > 0, "에러코드대분류");
    req(form.errMClass.seq > 0, "고장상태(중)");
    req(form.errLClass.seq > 0, "고장원인(소)");
    if (missing.length > 0) return { error: `필수 입력 누락: ${missing.join(", ")}` };
    // 부대비매입 행은 거래처가 행 단위 필수(전용 테이블 CustSeq).
    // ⚠ 단 수정 로드된 기존 행은 예외 — 운영 45/50행이 CustSeq 0(원화면 실태, ISNULL 0 조회)이라
    //   기존 행까지 막으면 재저장 자체가 불가하다(신규 행만 강제).
    const buyMissing = expPurchaseRows.some((r) => r.custSeq <= 0 && !(r.rowSeq && r.rowSeq > 0));
    if (buyMissing) return { error: "부대비매입 행에 거래처가 없는 행이 있습니다" };
    // 작업시간 행은 작업명 필수(EVDM_TSIASCustProcWorkExtraData.ItemSeq NOT NULL 실측)
    if (workTimeRows.some((r) => r.workItemSeq <= 0)) {
      return { error: "작업시간 행에 작업명이 없는 행이 있습니다" };
    }

    // rowSeq 는 수정 로드된 기존 행 키(U 모드 행 태깅에 사용) — 신규 모드에서는 실리지 않는다.
    const toItem = (r: MaterialRow | ExpenseRow): ProcessItemRowInput => ({
      rowSeq: r.rowSeq,
      costType: r.costTypeSeq,
      itemSeq: r.itemSeq,
      unitSeq: r.unitSeq,
      qty: num(r.qty),
      chargeType: r.chargeTypeSeq,
      currSeq: r.currSeq,
      price: num(r.price),
      curAmt: num(r.curAmt),
      curVat: num(r.curVat),
      totalAmt: num(r.totalAmt),
      vatRate: num(r.vatRate),
      isInclusedVAT: r.isInclusedVAT ? 1 : 0,
      umOutType: r.umOutTypeSeq > 0 ? r.umOutTypeSeq : undefined,
      cctrSeq: r.cctrSeq > 0 ? r.cctrSeq : undefined,
    });
    // ⚠ 작업시간 라벨→원컬럼 역전 매핑(WorkDateTo=작업시작일 라벨 — WorkTimeGrid 주석 근거)
    const toWork = (r: WorkTimeRow): ProcessWorkRowInput => ({
      rowSeq: r.rowSeq,
      workEmpSeq: r.workEmpSeq,
      workDateTo: ymd(r.workStartDate),
      workDateFr: ymd(r.workEndDate),
      workTimeTo: hm(r.workStartTime),
      workTimeFr: hm(r.workEndTime),
      manWork: num(r.manWork),
      manWorkUnit: r.manWorkUnitSeq,
      itemSeq: r.workItemSeq, // 필수(위 검증 통과분)
      remark: strOrUndef(r.remark),
    });
    const toBuy = (r: ExpenseRow): ProcessBuyRowInput => ({ ...toItem(r), custSeq: r.custSeq });
    const toQc = (r: QcRow): ProcessQcRowInput => ({
      rowSeq: r.rowSeq,
      // ★U/D 3키 패스스루(QcSave 는 ProcSeq+ProcQcSeq+ProcItemSeq 조인 — 누락=조용한 no-op)
      procItemSeq: r.procItemSeq,
      itemSeq: r.qcItemSeq,
      isFin: r.isFinSeq,
      qcCustSeq: r.qcCustSeq,
      wergAmt: r.wergAmt.trim() !== "" ? num(r.wergAmt) : undefined,
      lossCost: r.lossCost.trim() !== "" ? num(r.lossCost) : undefined,
      expectedLossAmt: r.expectedLossAmt.trim() !== "" ? num(r.expectedLossAmt) : undefined,
      claimType: strOrUndef(r.claimType),
      claimContents: strOrUndef(r.claimContents),
      causeType: strOrUndef(r.causeType),
      causeDeptSeq: r.causeDeptSeq > 0 ? r.causeDeptSeq : undefined,
      cause: strOrUndef(r.cause),
    });

    const payload: ProcessSaveInput = {
      custSeq: form.cust.seq,
      recvSeq: num(form.recvSeq),
      procState: form.procState.seq,
      procDate: ymd(form.procDate),
      procTitme: hm(form.procTitme),
      procDeptSeq: form.procDept.seq,
      procEmpSeq: form.procEmp.seq,
      itemSeq: form.item.seq,
      serialNo: form.serialNo.trim(),
      ashClass: form.ashClass.seq,
      asmClass: form.asmClass.seq,
      aslClass: form.aslClass.seq,
      errHClass: form.errHClass.seq,
      errMClass: form.errMClass.seq,
      errLClass: form.errLClass.seq,
      // 메모 5종 — NOT NULL·빈문자 허용(원 계약): 항상 전송
      asState: form.asState,
      asCause: form.asCause,
      asMeasure: form.asMeasure,
      asWorkList: form.asWorkList,
      asCheck: strOrUndef(form.asCheck),
      pjtSeq: form.project.seq > 0 ? form.project.seq : undefined,
      lotNo: strOrUndef(form.lotNo),
      repairTime: form.repairTime.trim() !== "" ? num(form.repairTime) : undefined,
      invoiceNoCom: strOrUndef(form.invoiceNoCom),
      partsShipDate: form.partsShipDate ? ymd(form.partsShipDate) : undefined,
      asProcCd: form.asProc.seq > 0 ? form.asProc.seq : undefined,
      materials: materialRows.length > 0 ? materialRows.map(toItem) : undefined,
      expenses: expSalesRows.length > 0 ? expSalesRows.map(toItem) : undefined,
      works: workTimeRows.length > 0 ? workTimeRows.map(toWork) : undefined,
      buys: expPurchaseRows.length > 0 ? expPurchaseRows.map(toBuy) : undefined,
      qcs: qcRows.length > 0 ? qcRows.map(toQc) : undefined,
      // 정비지시(SS4)·수금예정(SS5)은 원화면 저장 체인에 없음(실측) — 미전송이 원화면 재현
    };
    if (!isEdit || !initial) return { payload };

    // ── 수정(U) — 행별 A/U/D 태깅: 현재 그리드 vs 로드 스냅샷(initial) 비교 ──
    // 백엔드 계약: U 모드는 모든 행에 rowSeq(양수) 필수. 삭제된 기존 행은 스냅샷 데이터로
    // workingTag='D' 재구성(자식 Save 의 D 분기가 키로 삭제). ★투입자재+부대비매출은 같은
    // 테이블(ProcItemSeq 통합 공간)이라 신규 행 키 할당기를 공유한다(PK 충돌 방지).
    const withSeq = <T,>(rows: T[]): (T & { rowSeq: number })[] =>
      rows as (T & { rowSeq: number })[];
    const origMaterials = withSeq(initial.materialRows.map(toItem));
    const origExpenses = withSeq(initial.expSalesRows.map(toItem));
    const origWorks = withSeq(initial.workTimeRows.map(toWork));
    const origBuys = withSeq(initial.expPurchaseRows.map(toBuy));
    const origQcs = withSeq(initial.qcRows.map(toQc));

    const itemAlloc = makeSeqAllocator(
      [...origMaterials, ...origExpenses].map((r) => r.rowSeq),
    );
    const taggedMaterials = tagRowsForUpdate(materialRows.map(toItem), origMaterials, itemAlloc);
    const taggedExpenses = tagRowsForUpdate(expSalesRows.map(toItem), origExpenses, itemAlloc);
    const taggedWorks = tagRowsForUpdate(
      workTimeRows.map(toWork),
      origWorks,
      makeSeqAllocator(origWorks.map((r) => r.rowSeq)),
    );
    const taggedBuys = tagRowsForUpdate(
      expPurchaseRows.map(toBuy),
      origBuys,
      makeSeqAllocator(origBuys.map((r) => r.rowSeq)),
    );
    // QC: 웹 신규(A) 행은 ProcItemSeq 미보유(원화면은 품목행 기반이라 항상 보유) — 저장은 되나
    // 이후 U/D 3키 조인 대상이 아니게 된다(문서화된 한계, 운영 기존행 1,801/1,801 전부 보유).
    const taggedQcs = tagRowsForUpdate(
      qcRows.map(toQc),
      origQcs,
      makeSeqAllocator(origQcs.map((r) => r.rowSeq)),
    );

    const editPayload: ProcessSaveInput = {
      ...payload,
      workingTag: "U",
      procSeq: form.procSeq,
      procNo: form.procNo,
      // ★패스스루 — Save SP U 분기가 XML 값으로 무조건 덮어쓰는 필드(로드값 미반송 시 소실):
      //   Remark(운영 비공백 33,133건)·ProcPhoto(20건)·FileSeq(≠0 6,853건)
      remark: initial.passthrough.remark,
      procPhoto: initial.passthrough.procPhoto,
      fileSeq: initial.passthrough.fileSeq,
      materials: taggedMaterials.length > 0 ? taggedMaterials : undefined,
      expenses: taggedExpenses.length > 0 ? taggedExpenses : undefined,
      works: taggedWorks.length > 0 ? taggedWorks : undefined,
      buys: taggedBuys.length > 0 ? taggedBuys : undefined,
      qcs: taggedQcs.length > 0 ? taggedQcs : undefined,
    };
    return { payload: editPayload };
  };

  const onSave = async () => {
    setSaveMsg(null);
    setSaveErr(null);
    const { payload, error } = buildPayload();
    if (error || !payload) {
      setSaveErr(error ?? "페이로드 생성 실패");
      return;
    }
    setSaving(true);
    try {
      const r = await saveProcess(payload, userSeq);
      setSaveMsg(
        isEdit
          ? `수정 저장 완료 — 처리번호 ${r.procNo} (ProcSeq ${r.procSeq}) ※ 최신 상태 반영은 재조회`
          : `저장 완료 — 처리번호 ${r.procNo} (ProcSeq ${r.procSeq})`,
      );
      setForm((f) => ({ ...f, procSeq: r.procSeq, procNo: r.procNo }));
    } catch (e: unknown) {
      setSaveErr(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  // 삭제(D) — 헤더 체인만 실행(원화면 Del 스텝). Save D 분기가 자식(작업/자재/매입) 일괄 삭제,
  // Qc 잔존(원화면 동일). 연결 데이터가 있으면 원 Check 가 차단 메시지로 막는다.
  const onDelete = async () => {
    if (!isEdit || form.procSeq <= 0) return;
    if (
      !window.confirm(
        `처리번호 ${form.procNo || form.procSeq} 를 삭제합니다.\n` +
          `작업시간/투입자재/부대비 행이 함께 삭제됩니다(원화면 동일). 계속할까요?`,
      )
    ) {
      return;
    }
    setSaveMsg(null);
    setSaveErr(null);
    setSaving(true);
    try {
      await deleteProcess(form.procSeq, userSeq);
      onDeleted?.();
    } catch (e: unknown) {
      setSaveErr(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="rounded-[4px] border bg-white px-4 py-3 shadow-[0_1px_3px_rgba(22,34,47,.08)]"
      style={{ borderColor: "#c2cdd9" }}
    >
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[13px] font-bold text-[#26324a]">
          {isEdit ? `처리 수정 (${form.procNo || `ProcSeq ${form.procSeq}`})` : "처리 입력 (마스터)"}
        </span>
        <div className="flex items-center gap-2">
          {/* 원화면 버튼 3종 — Lua/점프 계약 미확정, 자리만(추측 배선 금지) */}
          {["이전내역 복사", "이동요청자재 가져오기", "가용재고"].map((b) => (
            <button
              key={b}
              type="button"
              disabled
              className="h-[28px] rounded-[3px] border border-[#c3cedb] px-3 text-[12px] text-[#9aa6b2]"
              title="후속 태스크(원화면 Lua/점프 계약 확정 후)"
            >
              {b}
            </button>
          ))}
        </div>
      </div>

      {/* procSeq(키)·userSeq(감사 귀속, P5 저장 배선용) 숨김 보존 */}
      <input type="hidden" value={form.procSeq} readOnly />
      <input type="hidden" value={userSeq} readOnly />

      {/* ── 접수 연결 + 처리 기본 ── */}
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <Field label="접수내부순번(RecvSeq)">
          <input
            className={`${INPUT_CLS} w-[140px]`}
            value={form.recvSeq}
            onChange={setStr("recvSeq")}
            inputMode="numeric"
            placeholder="접수 연결"
          />
        </Field>
        <Field label="접수번호">
          <input className={`${RO_CLS} w-[140px]`} value={form.recvNo} readOnly tabIndex={-1} />
        </Field>
        <Field label="처리번호">
          <input className={`${RO_CLS} w-[140px]`} value={form.procNo} readOnly tabIndex={-1} placeholder="저장 시 채번" />
        </Field>
        <Field label="처리상태">
          <CodeCombo table="U" major={8905} valueSeq={form.procState.seq} onChange={setCode("procState")} width={140} />
        </Field>
        <Field label="유무상">
          <CodeCombo table="U" major={2000023} valueSeq={form.asProc.seq} onChange={setCode("asProc")} width={140} />
        </Field>
        <Field label="결재문서상태">
          <input className={`${RO_CLS} w-[110px]`} value={form.cfmCode} readOnly tabIndex={-1} />
        </Field>
      </div>

      {/* ── 거래처/담당 ── */}
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-3">
        <Field label="거래처">
          <CodeHelpInput code="cust" valueSeq={form.cust.seq} valueName={form.cust.name} onPick={setCode("cust")} placeholder="거래처" />
        </Field>
        <Field label="처리부서">
          <CodeHelpInput code="dept" valueSeq={form.procDept.seq} valueName={form.procDept.name} onPick={setCode("procDept")} placeholder="처리부서" />
        </Field>
        <Field label="처리사원">
          <CodeHelpInput code="emp" valueSeq={form.procEmp.seq} valueName={form.procEmp.name} onPick={setCode("procEmp")} placeholder="처리사원" />
        </Field>
        <Field label="프로젝트">
          <CodeHelpInput code="project" valueSeq={form.project.seq} valueName={form.project.name} onPick={setCode("project")} placeholder="프로젝트" />
        </Field>
      </div>

      {/* ── 품목/장비 ── */}
      <div className="mt-3 flex flex-wrap items-end gap-x-4 gap-y-3">
        <Field label="품명">
          <CodeHelpInput code="item" valueSeq={form.item.seq} valueName={form.item.name} onPick={onPickItem} placeholder="품명" />
        </Field>
        <Field label="품번">
          <input className={`${RO_CLS} w-[140px]`} value={form.itemNo} readOnly tabIndex={-1} />
        </Field>
        <Field label="규격">
          <input className={`${RO_CLS} w-[160px]`} value={form.spec} readOnly tabIndex={-1} />
        </Field>
        <Field label="기종">
          <input className={`${INPUT_CLS} w-[140px]`} value={form.lotNo} onChange={setStr("lotNo")} placeholder="기종/Lot" />
        </Field>
        <Field label="호기">
          <input className={`${INPUT_CLS} w-[120px]`} value={form.serialNo} onChange={setStr("serialNo")} maxLength={20} placeholder="호기 번호" />
        </Field>
      </div>

      {/* ── AS 분류(종속) + 에러코드(독립 콤보 — 화면 메타 실측) ── */}
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-3">
        <Field label="AS대분류">
          <DependentCombo level={1} valueSeq={form.ashClass.seq} onChange={onPickAsh} width={160} />
        </Field>
        <Field label="클레임유형(중)">
          <DependentCombo level={2} parentSeq={form.ashClass.seq} valueSeq={form.asmClass.seq} onChange={onPickAsm} width={160} />
        </Field>
        <Field label="클레임유형(소)">
          <DependentCombo level={3} parentSeq={form.asmClass.seq} valueSeq={form.aslClass.seq} onChange={setCode("aslClass")} width={160} />
        </Field>
        <Field label="에러코드대분류">
          <CodeCombo table="U" major={10013} valueSeq={form.errHClass.seq} onChange={setCode("errHClass")} width={160} />
        </Field>
        <Field label="고장상태(중)">
          <CodeCombo table="U" major={10014} valueSeq={form.errMClass.seq} onChange={setCode("errMClass")} width={160} />
        </Field>
        <Field label="고장원인(소)">
          <CodeCombo table="U" major={10015} valueSeq={form.errLClass.seq} onChange={setCode("errLClass")} width={160} />
        </Field>
      </div>

      {/* ── 일자/시간 ── */}
      <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-4">
        <Field label="처리일">
          <input type="date" className={INPUT_CLS} value={form.procDate} onChange={setStr("procDate")} />
        </Field>
        <Field label="처리시간">
          <input type="time" className={INPUT_CLS} value={form.procTitme} onChange={setStr("procTitme")} />
        </Field>
        <Field label="접수일">
          <input type="date" className={INPUT_CLS} value={form.recvDate} onChange={setStr("recvDate")} />
        </Field>
        <Field label="접수시간">
          <input type="time" className={INPUT_CLS} value={form.recvTime} onChange={setStr("recvTime")} />
        </Field>
        <Field label="요청일">
          <input type="date" className={INPUT_CLS} value={form.reqDate} onChange={setStr("reqDate")} />
        </Field>
        <Field label="요청시간">
          <input type="time" className={INPUT_CLS} value={form.reqTime} onChange={setStr("reqTime")} />
        </Field>
        <Field label="부품발송일">
          <input type="date" className={INPUT_CLS} value={form.partsShipDate} onChange={setStr("partsShipDate")} />
        </Field>
        <Field label="총정비시간">
          <input className={INPUT_CLS} value={form.repairTime} onChange={setStr("repairTime")} inputMode="decimal" />
        </Field>
      </div>

      {/* ── 요청자/기타 ── */}
      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-4">
        <Field label="요청자">
          <input className={INPUT_CLS} value={form.reqName} onChange={setStr("reqName")} />
        </Field>
        <Field label="요청자연락처">
          <input className={INPUT_CLS} value={form.reqCall} onChange={setStr("reqCall")} />
        </Field>
        <Field label="접수명">
          <input className={INPUT_CLS} value={form.recvName} onChange={setStr("recvName")} />
        </Field>
        <Field label="대표자">
          <input className={INPUT_CLS} value={form.owner} onChange={setStr("owner")} />
        </Field>
        <Field label="Invoice No.">
          <input className={INPUT_CLS} value={form.invoiceNoCom} onChange={setStr("invoiceNoCom")} />
        </Field>
        <Field label="기타출고번호">
          <input className={`${RO_CLS} w-full`} value={form.inOutNo} readOnly tabIndex={-1} title="기타출고 연동 표시(원화면 연동 필드)" />
        </Field>
      </div>

      {/* ── 메모탭 5 (점검내용/AS현상/원인/대책/작업내용) ── */}
      <div className="mt-4">
        <span className="mb-1 block text-[11px] font-bold text-[#5b6b7c]">처리 메모</span>
        <ReceptionMemoTabs
          tabs={PROCESS_MEMO_TABS}
          values={{
            asCheck: form.asCheck,
            asState: form.asState,
            asCause: form.asCause,
            asMeasure: form.asMeasure,
            asWorkList: form.asWorkList,
          }}
          onChange={onMemoChange}
          ariaLabel="처리 메모"
        />
      </div>

      {/* ── 하단 탭 10 — P2~P4 자리 ── */}
      <div className="mt-4" role="tablist" aria-label="처리 상세 탭">
        <div className="flex flex-wrap gap-1">
          {BOTTOM_TABS.map((t) => {
            const selected = t === bottomTab;
            return (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => setBottomTab(t)}
                className={
                  "rounded-t-[3px] border border-b-0 px-3 py-1.5 text-[12px] font-bold " +
                  (selected
                    ? "border-[#c3cedb] bg-white text-[#1e5fb4]"
                    : "border-[#d8e0e9] bg-[#eef3f8] text-[#5b6b7c] hover:text-[#26324a]")
                }
              >
                {t}
              </button>
            );
          })}
        </div>
        <div className="rounded-b-[3px] rounded-tr-[3px] border border-[#d8e0e9] bg-white px-3 py-3">
          {bottomTab === "작업시간" ? (
            <WorkTimeGrid rows={workTimeRows} onChange={setWorkTimeRows} />
          ) : bottomTab === "투입자재" ? (
            <MaterialGrid rows={materialRows} onChange={setMaterialRows} />
          ) : bottomTab === "부대비매출" ? (
            <ExpenseGrid variant="sales" rows={expSalesRows} onChange={setExpSalesRows} />
          ) : bottomTab === "부대비매입" ? (
            <ExpenseGrid variant="purchase" rows={expPurchaseRows} onChange={setExpPurchaseRows} />
          ) : bottomTab === "정비지시내역" ? (
            <WorkOrderGrid rows={workOrderRows} onChange={setWorkOrderRows} />
          ) : bottomTab === "수금예정사항" ? (
            <CollectPlanGrid rows={collectPlanRows} onChange={setCollectPlanRows} />
          ) : bottomTab === "품질관리" ? (
            <QcGrid rows={qcRows} onChange={setQcRows} />
          ) : bottomTab === "사진정보" ? (
            <ProcessPhotoTab />
          ) : bottomTab === "파일업로드" ? (
            <ProcessFileTab title="파일업로드" channel="ch2000003" />
          ) : (
            <ProcessFileTab title="접수_파일" channel="ch2000001" />
          )}
        </div>
      </div>

      {/* ── 저장/삭제 — 6체인·12SP EXEC 위임(결재확정 연쇄 포함). 게이트 OFF 동안 403. ── */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void onSave()}
          disabled={saving || (!isEdit && form.procSeq > 0)}
          className="h-[30px] rounded-[3px] px-5 text-[13px] font-bold text-white disabled:opacity-60"
          style={{ backgroundColor: "#1d2f44" }}
          title={
            isEdit
              ? "수정 저장(WorkingTag=U) — 그리드 행은 추가/수정/삭제가 행별 반영됩니다"
              : form.procSeq > 0
                ? "이미 저장된 처리(신규 저장 전용)"
                : "신규 처리 저장"
          }
        >
          {saving ? "저장중…" : isEdit ? "수정 저장" : "저장"}
        </button>
        {isEdit && (
          <button
            type="button"
            onClick={() => void onDelete()}
            disabled={saving}
            className="h-[30px] rounded-[3px] border border-[#e0a9a9] bg-[#fdf3f3] px-4 text-[13px] font-bold text-[#c22525] hover:bg-[#fbe7e7] disabled:opacity-60"
            title="삭제(WorkingTag=D) — 자식 행 일괄 삭제, 연결 데이터가 있으면 원화면 검증이 차단"
          >
            삭제
          </button>
        )}
        {saveMsg && (
          <span className="rounded-[3px] border border-[#bfe0c2] bg-[#eef8ef] px-2.5 py-1 text-[12px] font-bold text-[#1d7a2a]">
            {saveMsg}
          </span>
        )}
        {saveErr && (
          <span className="rounded-[3px] border border-[#f3c1c1] bg-[#fdeaea] px-2.5 py-1 text-[12px] font-bold text-[#c22525]">
            {saveErr}
          </span>
        )}
        {!saveMsg && !saveErr && (
          <span className="text-[11px] text-[#7c8b9c]">
            {isEdit
              ? "수정 모드(WorkingTag=U) — 결재확정 대기행이 재생성됩니다(원화면 동일). 게이트 개방 전에는 403(조회 전용)이 정상입니다."
              : "신규 처리(WorkingTag=A) — 쓰기 게이트 개방 전에는 403(조회 전용) 응답이 정상입니다. 저장 시 결재확정 대기행이 함께 생성됩니다(원화면 동일)."}
          </span>
        )}
      </div>
    </div>
  );
}
