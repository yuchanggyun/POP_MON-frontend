"use client";
// app/(protected)/svc/reception/_components/ReceptionMasterForm.tsx
// 서비스접수(2000040 FrmSIASCustRecv_evdm) 마스터 폼 — R1(마스터폼 + 코드값 배선)만 담당.
//
// 원칙(설계 §1 / CLAUDE.md): 코드값은 **SEQ(키)를 내부 상태로 숨기고 NAME만 표시**한다.
//   - 대용량 코드도움 → <CodeHelpInput code=...>  (SEQ 숨김, 돋보기 검색)
//   - AS 대/중/소 종속 → <DependentCombo level=1/2/3>  (상위 seq → 하위 parentSeq)
//   - 고정 minor 콤보 → <CodeCombo table=U|S major=...>
//   - F 컴포넌트(커밋 a684871)를 그대로 사용한다(재구현 금지).
//
// ⚠ 범위 경계 (R5 갱신, 운영 실측 2026-08-05 READ-ONLY)
//   - 저장 배선: **Check→Save 2단**(마스터+호기/사양+메모/신품교체 전부 DataBlock1) —
//     saveReception 로 end-to-end 연결 완료. 게이트(SVC_WRITE_ENABLED_RECEPTION) OFF 동안 403.
//   - 판매이력조회 탭: 원 SP(evdm_SSIASCustRecvItemSalesQuery) 배선 완료(조회 전용).
//   - 출고요청부품/딜러요청부품 그리드: **원화면(2000040) 138005 스텝 전수에 저장 SP 바인딩이
//     존재하지 않음**(실측) — 원화면에서도 조회/스테이징 용도라 저장 배선 대상이 아님.
//     UI+상태 유지(저장 페이로드에 미포함).
//   - InvoiceDate/보증시작·종료일/ProcSeq 는 운영 Save SP INSERT 목록에 없어(실측) 미저장 —
//     조회 표시용 입력만 유지하고 저장 페이로드에서 제외한다.
//   - 사업부문 BizUnit: `_SCACodeHelpBizUnit`(DML-0 실측) lookup 등재 완료 → LookupCombo 배선.
import { useEffect, useState } from "react";
import CodeHelpInput from "../../_components/lookup/CodeHelpInput";
import CodeCombo from "../../_components/lookup/CodeCombo";
import DependentCombo from "../../_components/lookup/DependentCombo";
import LookupCombo from "../../_components/lookup/LookupCombo";
import {
  deleteReception,
  saveReception,
  type ReceptionItem,
  type ReceptionMaster,
  type ReceptionSaveInput,
} from "../_lib/api";
import ReceptionMemoTabs, { type MemoTab } from "./ReceptionMemoTabs";
import NewPartsReplaceTab from "./NewPartsReplaceTab";
import ReceptionExtraInfoTab, { type ExtraInfoValues } from "./ReceptionExtraInfoTab";
import SalesHistoryTab from "./SalesHistoryTab";
import ShipReqPartsTab, { type ShipReqPartRow } from "./ShipReqPartsTab";
import DealerReqPartsTab, { type DealerReqPartRow } from "./DealerReqPartsTab";
import ReceptionAttachTab from "./ReceptionAttachTab";

// ── 코드값: SEQ(키) + NAME(표시) 쌍 ──────────────────────────────────────────
type Code = { seq: number; name: string };
const EMPTY_CODE: Code = { seq: 0, name: "" };

interface ReceptionForm {
  // 키(숨김)
  recvSeq: number; // 0 = 신규
  recvNo: string; // 수정(U) 시 필수 — Save U 분기가 XML 값으로 갱신
  // 일자/시간 (비-코드, date/time input)
  recvDate: string;
  recvTime: string;
  reqDate: string;
  reqTime: string;
  invoiceDate: string;
  finishExpDate: string;
  assureDateFr: string;
  assureDateTo: string;
  buyerSellDate: string;
  failDate: string;
  claimedDate: string;
  // 비-코드 스칼라
  procSeq: string;
  inOutType: string;
  sourceKeySeq: string;
  sourceKeySerl: string;
  reqName: string;
  reqCall: string;
  serialNo: string; // 호기(SerialNo) — 신규 접수 필수(_TSIASCustRecv NOT NULL, max 20자)
  recvName: string; // 접수명(RecvName, max 100) — ★충실도 대조로 발견된 누락 입력(2026-08-23)
  address: string; // 주소(→_TSIASCustRecv.Addr) — ★동일 대조로 발견된 누락 입력
  // 코드값(코드도움)
  cust: Code;
  buyer: Code;
  item: Code;
  itemNo: string; // item 선택 시 extra 로 자동채움
  itemName: string;
  spec: string;
  lot: Code; // 기종/Lot — params.param1 = item.seq
  tool: Code;
  recvDept: Code;
  recvEmp: Code;
  dept: Code;
  emp: Code;
  owner: Code; // 소유자 → dvplace
  project: Code; // PJTSeq
  // AS 대/중/소 (종속콤보)
  ashClass: Code;
  asmClass: Code;
  aslClass: Code;
  // 사업부문(마스터 lookup — minor 아님, _SCACodeHelpBizUnit)
  bizUnit: Code;
  // 고정콤보(minor)
  smExpKind: Code; // 내수/수출
  chargeType: Code; // 유무상
  umGuarantType: Code; // 보증형태
  workProcAreaCd: Code; // 작업점
  delvConditionCd: Code; // 인도조건
  asProcCd: Code; // 접수형태
  // 메모(순수 textarea, DataBlock1 컬럼) — R2
  //   마스터 메모탭 3
  remark: string; // 비고 Remark
  asState: string; // 현상 ASState
  asCheck: string; // 점검내용 ASCheck
  //   신품교체 메모탭 4
  researchComment: string; // 연구소 ResearchComment
  qcComment: string; // QC QCComment
  branchComment: string; // 지점 BranchComment
  confComment: string; // 결재사유 ConfComment
  //   추가정보(호기/사양) 단건 — R3. EVDM_TSIASCustRecv 컬럼(DataBlock1 경유 저장).
  //   ⚠ 저장은 ItemSave(DataBlock2)가 아니라 마스터 Save가 DataBlock1에서 직접 수행(운영 실측).
  suffName: string; // 부모장비기종명 SuffName (max 10) — SuffSeq2 미저장, CODEHELP 후속
  hogi: string; // 호기 Hogi (max 50)
  workOilCapa1: string; // 작동유량 decimal(19,5)
  workOilCapa2: string; // 작동압력1 decimal(19,5)
  workPress: string; // 작동압력2 decimal(19,5)
  accGasPress: string; // ACC가스압력 decimal(19,5)
  bhCasPress1: string; // BH가스압력1 decimal(19,5)
  bhCasPress2: string; // BH가스압력2 decimal(19,5)
  reliefPress: string; // 릴리프압력 decimal(19,5)
  useTime: string; // 사용시간 nchar(8)→max 4
  zipCD: string; // ZipCD nchar(16)→max 8
}

const EMPTY_FORM: ReceptionForm = {
  recvSeq: 0,
  recvNo: "",
  recvDate: "",
  recvTime: "",
  reqDate: "",
  reqTime: "",
  invoiceDate: "",
  finishExpDate: "",
  assureDateFr: "",
  assureDateTo: "",
  buyerSellDate: "",
  failDate: "",
  claimedDate: "",
  procSeq: "",
  inOutType: "",
  sourceKeySeq: "",
  sourceKeySerl: "",
  reqName: "",
  reqCall: "",
  serialNo: "",
  recvName: "",
  address: "",
  cust: EMPTY_CODE,
  buyer: EMPTY_CODE,
  item: EMPTY_CODE,
  itemNo: "",
  itemName: "",
  spec: "",
  lot: EMPTY_CODE,
  tool: EMPTY_CODE,
  recvDept: EMPTY_CODE,
  recvEmp: EMPTY_CODE,
  dept: EMPTY_CODE,
  emp: EMPTY_CODE,
  owner: EMPTY_CODE,
  project: EMPTY_CODE,
  ashClass: EMPTY_CODE,
  asmClass: EMPTY_CODE,
  aslClass: EMPTY_CODE,
  bizUnit: EMPTY_CODE,
  smExpKind: EMPTY_CODE,
  chargeType: EMPTY_CODE,
  umGuarantType: EMPTY_CODE,
  workProcAreaCd: EMPTY_CODE,
  delvConditionCd: EMPTY_CODE,
  asProcCd: EMPTY_CODE,
  remark: "",
  asState: "",
  asCheck: "",
  researchComment: "",
  qcComment: "",
  branchComment: "",
  confComment: "",
  suffName: "",
  hogi: "",
  workOilCapa1: "",
  workOilCapa2: "",
  workPress: "",
  accGasPress: "",
  bhCasPress1: "",
  bhCasPress2: "",
  reliefPress: "",
  useTime: "",
  zipCD: "",
};

// ── 수정 모드 로드(U) — 조회 결과(master+시트 1행) → 폼 상태 매핑 ─────────────
// 조회 SP evdm_SSIASCustRecvQuery 는 폼 바인딩 필드 대부분을 SEQ+NAME 으로 반환한다
// (운영 본문 실측 2026-08-23). ⚠예외: FailDate/ClaimedDate 는 조회 SP 미반환 — 원화면도
// 같은 SP 를 쓰므로 수정 화면에 빈 값으로 뜨고 저장 시 빈 값으로 덮인다(원화면 동일 동작,
// 운영 실사용 5/200 미만). 이 재현 특성은 원장에 기록.
const s = (v: unknown): string => (v === null || v === undefined ? "" : String(v));
const n = (v: unknown): number => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};
/** 'YYYYMMDD' | 'YYYY-MM-DD...' → date input 값. 1900-01-01(미지정 센티널)은 공란. */
const isoDate = (v: unknown): string => {
  const t = s(v).trim();
  if (/^\d{8}$/.test(t)) return `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}`;
  const d = t.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && d !== "1900-01-01" ? d : "";
};
/** 'HHMM' → 'HH:MM' (공백/빈값은 공란) */
const isoTime = (v: unknown): string => {
  const t = s(v).trim();
  return /^\d{4}$/.test(t) ? `${t.slice(0, 2)}:${t.slice(2, 4)}` : "";
};
const code = (seq: unknown, name: unknown): Code => ({ seq: n(seq), name: s(name).trim() });

export function formFromMaster(m: ReceptionMaster, item?: ReceptionItem): ReceptionForm {
  const mm = m as Record<string, unknown>; // passthrough 필드(스키마 밖 실측 컬럼) 접근
  return {
    ...EMPTY_FORM,
    recvSeq: n(m.RecvSeq),
    recvNo: s(m.RecvNo),
    recvDate: isoDate(m.RecvDate),
    recvTime: isoTime(m.RecvTime),
    reqDate: isoDate(m.ReqDate),
    reqTime: isoTime(m.ReqTime),
    invoiceDate: isoDate(mm.InvoiceDate),
    finishExpDate: isoDate(m.FinishExpDate),
    assureDateFr: isoDate(m.AssureDateFr),
    assureDateTo: isoDate(m.AssureDateTo),
    buyerSellDate: isoDate(mm.BuyerSellDate),
    reqName: s(m.ReqName),
    reqCall: s(m.ReqCall),
    serialNo: s(m.SerialNo),
    recvName: s(m.RecvName),
    address: s(m.Address),
    cust: code(m.CustSeq, m.CustName),
    buyer: code(mm.BuyerCustSeq, mm.BuyerCustName),
    item: code(mm.ItemSeq, m.ItemName),
    itemNo: s(m.ItemNo),
    itemName: s(m.ItemName),
    spec: s(m.Spec),
    lot: { seq: n(mm.LotSeq), name: s(m.LotNo).trim() },
    tool: code(mm.ToolSeq, mm.ToolNo),
    recvDept: code(mm.RecvDeptSeq, m.RecvDeptName),
    recvEmp: code(mm.RecvEmpSeq, m.RecvEmpName),
    dept: code(mm.DeptSeq, m.DeptName),
    emp: code(mm.EmpSeq, m.EmpName),
    owner: code(mm.DVPlaceSeq, m.DVPlaceName),
    project: code(mm.PJTseq ?? mm.PJTSeq, m.PJTName),
    ashClass: code(m.ASHClass, m.ASHClassName),
    asmClass: code(m.ASMClass, m.ASMClassName),
    aslClass: code(m.ASLClass, m.ASLClassName),
    bizUnit: code(mm.BizUnit, m.BizUnitName),
    smExpKind: code(mm.SMExpKind, m.SMExpKindName),
    chargeType: code(mm.ChargeType, m.ChargeTypeName),
    umGuarantType: code(mm.UMGuarantType, m.UMGuarantTypeName),
    workProcAreaCd: code(mm.WorkProcAreaCd, mm.WorkProcAreaName),
    delvConditionCd: code(mm.DelvConditionCd, m.DelvConditionName),
    asProcCd: code(mm.ASProcCd, mm.ASProcName),
    remark: s(m.Remark),
    asState: s(m.ASState),
    asCheck: s(m.ASCheck),
    researchComment: s(mm.ResearchComment),
    qcComment: s(mm.QCComment),
    branchComment: s(mm.BranchComment),
    confComment: s(mm.ConfComment),
    // 추가정보(호기/사양) — 마스터에도 있으나 시트 1행이 정본(ItemQuery 14열)
    suffName: s(item?.SuffName ?? mm.SuffName),
    hogi: s(item?.Hogi ?? mm.Hogi),
    workOilCapa1: s(item?.WorkOilCapa1 ?? ""),
    workOilCapa2: s(item?.WorkOilCapa2 ?? ""),
    workPress: s(item?.WorkPress ?? ""),
    accGasPress: s(item?.AccGasPress ?? ""),
    bhCasPress1: s(item?.BHCasPress1 ?? ""),
    bhCasPress2: s(item?.BHCasPress2 ?? ""),
    reliefPress: s(item?.ReliefPress ?? ""),
    useTime: s(item?.UseTime ?? "").trim(),
    zipCD: s(item?.ZipCD ?? "").trim(),
  };
}

// ── 메모탭 정의 (키=폼 컬럼명, 라벨=화면 표기) ──────────────────────────────
const MASTER_MEMO_TABS: MemoTab[] = [
  { key: "remark", label: "비고" },
  { key: "asState", label: "현상" },
  { key: "asCheck", label: "점검내용" },
];

// ── UI 상수(기존 Client.tsx 톤과 일치) ───────────────────────────────────────
const LABEL_CLS = "text-[11px] font-bold text-[#5b6b7c]";
const DATE_CLS =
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

// ── 저장 페이로드 변환 (R5) ──────────────────────────────────────────────────
// 원 SP 계약(운영 NET-ZERO 실측): 일자 'YYYYMMDD' 8자 / 시간 'HHMM' 4자.
// <input type=date|time> 값("YYYY-MM-DD"/"HH:MM")에서 구분자를 제거해 변환한다.
const ymd = (v: string) => v.replaceAll("-", "");
const hm = (v: string) => v.replace(":", "").slice(0, 4);
/** 빈 문자열이 아닌 수치 입력만 number 로 (decimal 입력 그리드/압력류) */
const numOrUndef = (v: string): number | undefined => {
  const t = v.trim();
  if (t === "") return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
};
const strOrUndef = (v: string): string | undefined => (v.trim() === "" ? undefined : v);
/** 코드 seq>0 만 전달 (0 = 미선택) */
const seqOrUndef = (c: Code): number | undefined => (c.seq > 0 ? c.seq : undefined);

/**
 * 폼 → ReceptionSaveInput. 필수 누락은 사용자 라벨로 모아 에러 반환(백엔드 REQUIRED_KEYS 와
 * 동일 집합 — 필드명이 아니라 화면 라벨로 안내). lotNo 는 기종/Lot 코드도움의 **name**(문자키
 * LotNo — F lookup 계약: seqCol=LotSeq, nameCol=LotNo)이다.
 */
function buildPayload(form: ReceptionForm): { payload?: ReceptionSaveInput; error?: string } {
  const missing: string[] = [];
  const req = (ok: boolean, label: string) => {
    if (!ok) missing.push(label);
  };
  req(form.cust.seq > 0, "거래처");
  req(form.ashClass.seq > 0, "AS대분류");
  req(form.asmClass.seq > 0, "AS중분류");
  req(form.aslClass.seq > 0, "AS소분류");
  req(form.recvDate !== "", "접수일자");
  req(form.recvTime !== "", "접수시간");
  req(form.recvDept.seq > 0, "접수부서");
  req(form.recvEmp.seq > 0, "접수사원");
  req(form.reqDate !== "", "요청일자");
  req(form.reqTime !== "", "요청시간");
  req(form.reqName.trim() !== "", "요청자");
  req(form.reqCall.trim() !== "", "연락처");
  req(form.dept.seq > 0, "담당부서");
  req(form.emp.seq > 0, "담당사원");
  req(form.chargeType.seq > 0, "유무상");
  req(form.item.seq > 0, "품목");
  req(form.serialNo.trim() !== "", "호기(SerialNo)");
  req(form.asState.trim() !== "", "현상(ASState)");
  req(form.bizUnit.seq > 0, "사업부문");
  req(form.lot.name.trim() !== "", "기종/Lot");
  if (missing.length > 0) {
    return { error: `필수 입력 누락: ${missing.join(", ")}` };
  }

  const payload: ReceptionSaveInput = {
    custSeq: form.cust.seq,
    ashClass: form.ashClass.seq,
    asmClass: form.asmClass.seq,
    aslClass: form.aslClass.seq,
    recvDate: ymd(form.recvDate),
    recvTime: hm(form.recvTime),
    recvDeptSeq: form.recvDept.seq,
    recvEmpSeq: form.recvEmp.seq,
    reqDate: ymd(form.reqDate),
    reqTime: hm(form.reqTime),
    reqName: form.reqName.trim(),
    reqCall: form.reqCall.trim(),
    deptSeq: form.dept.seq,
    empSeq: form.emp.seq,
    chargeType: form.chargeType.seq,
    itemSeq: form.item.seq,
    serialNo: form.serialNo.trim(),
    asState: form.asState,
    bizUnit: form.bizUnit.seq,
    lotNo: form.lot.name.trim(),
    // ── 선택 필드 — 값이 있을 때만 (백엔드가 undefined 는 XML 에서 생략) ──
    pjtSeq: seqOrUndef(form.project),
    remark: strOrUndef(form.remark),
    delvConditionCd: seqOrUndef(form.delvConditionCd),
    finishExpDate: form.finishExpDate ? ymd(form.finishExpDate) : undefined,
    smExpKind: seqOrUndef(form.smExpKind),
    toolSeq: seqOrUndef(form.tool),
    dvPlaceSeq: seqOrUndef(form.owner),
    // 추가정보(호기/사양) — DataBlock1 경유(R3)
    suffName: strOrUndef(form.suffName),
    hogi: strOrUndef(form.hogi),
    workOilCapa1: numOrUndef(form.workOilCapa1),
    workOilCapa2: numOrUndef(form.workOilCapa2),
    workPress: numOrUndef(form.workPress),
    accGasPress: numOrUndef(form.accGasPress),
    bhCasPress1: numOrUndef(form.bhCasPress1),
    bhCasPress2: numOrUndef(form.bhCasPress2),
    reliefPress: numOrUndef(form.reliefPress),
    useTime: strOrUndef(form.useTime),
    zipCD: strOrUndef(form.zipCD),
    recvName: strOrUndef(form.recvName),
    address: strOrUndef(form.address),
    // 마스터 확장(R5) — 메모/신품교체/코드/일자/원천연결
    asCheck: strOrUndef(form.asCheck),
    researchComment: strOrUndef(form.researchComment),
    qcComment: strOrUndef(form.qcComment),
    branchComment: strOrUndef(form.branchComment),
    confComment: strOrUndef(form.confComment),
    workProcAreaCd: seqOrUndef(form.workProcAreaCd),
    asProcCd: seqOrUndef(form.asProcCd),
    umGuarantType: seqOrUndef(form.umGuarantType),
    buyerSellDate: form.buyerSellDate ? ymd(form.buyerSellDate) : undefined,
    failDate: form.failDate ? ymd(form.failDate) : undefined,
    claimedDate: form.claimedDate ? ymd(form.claimedDate) : undefined,
    buyerCustSeq: seqOrUndef(form.buyer),
    inOutType: numOrUndef(form.inOutType),
    sourceKeySeq: numOrUndef(form.sourceKeySeq),
    sourceKeySerl: numOrUndef(form.sourceKeySerl),
    // ⚠ invoiceDate/assureDateFr·To/procSeq 는 운영 Save SP INSERT 목록에 없어(실측) 미전송.
  };
  // 수정 모드(U) — 기존 키를 실어 Save U 분기(UPDATE)로 위임
  if (form.recvSeq > 0) {
    payload.workingTag = "U";
    payload.recvSeq = form.recvSeq;
    payload.recvNo = form.recvNo;
  }
  return { payload };
}

// 하단 탭 6 — R2 신품교체 · R3 추가정보 · R4 판매이력조회/출고요청부품/딜러요청부품/첨부파일
const BOTTOM_TABS = [
  "추가정보",
  "첨부파일관리",
  "판매이력조회",
  "출고요청부품",
  "신품교체",
  "딜러요청부품",
] as const;

export default function ReceptionMasterForm({
  userSeq,
  initial,
  onDeleted,
}: {
  userSeq: number;
  /** 수정 모드 초기값 — Client 조회 결과를 불러온다(부모가 key={recvSeq}로 리마운트). */
  initial?: ReceptionForm;
  /** 삭제 성공 콜백(부모가 조회 결과/수정 모드 해제) */
  onDeleted?: () => void;
}) {
  const [form, setForm] = useState<ReceptionForm>(initial ?? EMPTY_FORM);
  const [bottomTab, setBottomTab] = useState<string>("신품교체");
  // R4 입력 그리드 — UI+상태만(저장 미연결, R5 이월). DataBlock1(마스터폼)과 별개의
  // (미확정) DataBlock 이므로 ReceptionForm 이 아니라 독립 상태로 둔다. 탭 전환에도 보존.
  const [shipReqRows, setShipReqRows] = useState<ShipReqPartRow[]>([]);
  const [dealerReqRows, setDealerReqRows] = useState<DealerReqPartRow[]>([]);
  // 저장 상태(R5) — 게이트 OFF 동안 백엔드가 403("쓰기 비활성")을 돌려준다.
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState<string | null>(null);

  // RecvDate 당일 기본 — 서버/클라이언트 시각차로 인한 hydration 불일치를 피하려면
  // 클라이언트 마운트 후에만 today 를 넣어야 한다(초기 HTML엔 빈 값). 이 규칙(effect 내 setState)
  // 은 이 hydration-safe 기본값 패턴에는 오탐이므로 국소 비활성.
  useEffect(() => {
    setForm((f) => (f.recvSeq === 0 && f.recvDate === "" ? { ...f, recvDate: todayIso() } : f));
  }, []);

  // 스칼라/일자 필드 변경
  const setStr =
    (key: keyof ReceptionForm) => (e: React.ChangeEvent<HTMLInputElement>) => {
      const v = e.target.value;
      setForm((f) => ({ ...f, [key]: v }));
    };

  // 코드도움/콤보 공통 — SEQ+NAME 저장
  const setCode =
    (key: keyof ReceptionForm) => (seq: number, name: string) => {
      setForm((f) => ({ ...f, [key]: { seq, name } }));
    };

  // 메모(textarea) 공통 — 탭 key = 폼 컬럼명. 상위 폼 상태에 반영.
  const onMemoChange = (key: string, value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  // 추가정보(호기/사양) 단건 — 탭 key = 폼 컬럼명(camel). 상위 폼 상태에 반영. R3.
  const onExtraChange = (key: keyof ExtraInfoValues, value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  // 품목 선택 — extra(itemNo/itemName/spec) 자동채움 + 종속된 기종/Lot 초기화
  const onPickItem = (seq: number, name: string, extra?: Record<string, unknown>) => {
    const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
    setForm((f) => ({
      ...f,
      item: { seq, name },
      itemNo: str(extra?.ItemNo ?? extra?.itemNo),
      itemName: str(extra?.ItemName ?? extra?.itemName ?? name),
      spec: str(extra?.Spec ?? extra?.spec),
      lot: EMPTY_CODE, // 상위(품목)가 바뀌면 기종/Lot 재선택
    }));
  };

  // AS 대분류 변경 → 중/소 초기화, 중분류 변경 → 소 초기화 (종속 무결성)
  const onPickAsh = (seq: number, name: string) =>
    setForm((f) => ({ ...f, ashClass: { seq, name }, asmClass: EMPTY_CODE, aslClass: EMPTY_CODE }));
  const onPickAsm = (seq: number, name: string) =>
    setForm((f) => ({ ...f, asmClass: { seq, name }, aslClass: EMPTY_CODE }));

  // 저장(R5) — Check→Save 2단은 백엔드 위임. 프론트는 검증→변환→POST.
  const onSave = async () => {
    setSaveMsg(null);
    setSaveErr(null);
    const { payload, error } = buildPayload(form);
    if (error || !payload) {
      setSaveErr(error ?? "페이로드 생성 실패");
      return;
    }
    setSaving(true);
    try {
      const isUpdate = form.recvSeq > 0;
      const r = await saveReception(payload, userSeq);
      setSaveMsg(
        `${isUpdate ? "수정" : "저장"} 완료 — 접수번호 ${r.recvNo} (RecvSeq ${r.recvSeq})`,
      );
      setForm((f) => ({ ...f, recvSeq: r.recvSeq, recvNo: r.recvNo }));
    } catch (e: unknown) {
      setSaveErr(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  // 삭제(D) — 연결 처리/정비지시가 있으면 원 Check 가 차단(메시지 그대로 표기)
  const onDelete = async () => {
    if (form.recvSeq <= 0) return;
    if (!window.confirm(`접수 ${form.recvNo}(RecvSeq ${form.recvSeq})를 삭제할까요?`)) return;
    setSaveMsg(null);
    setSaveErr(null);
    setSaving(true);
    try {
      await deleteReception(form.recvSeq, userSeq);
      setSaveMsg(`삭제 완료 — 접수번호 ${form.recvNo}`);
      setForm(EMPTY_FORM);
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
          {form.recvSeq > 0 ? `접수 수정 — ${form.recvNo} (RecvSeq ${form.recvSeq})` : "접수 입력 (신규)"}
        </span>
        <div className="flex items-center gap-2">
          {/* 판매이력조회 — 하단 탭으로 이동(탭 안에서 원 SP 조회, R5 배선) */}
          <button
            type="button"
            onClick={() => setBottomTab("판매이력조회")}
            className="h-[28px] rounded-[3px] border border-[#c3cedb] px-3 text-[12px] text-[#33445a] hover:bg-[#eef3f8]"
            title="하단 판매이력조회 탭으로 이동"
          >
            판매이력조회
          </button>
          <button
            type="button"
            disabled
            className="h-[28px] rounded-[3px] border border-[#c3cedb] px-3 text-[12px] text-[#9aa6b2]"
            title="후속 태스크"
          >
            최종보증정보가져오기
          </button>
        </div>
      </div>

      {/* recvSeq(키) 숨김 — 신규=0, 수정 시 로드값 주입(R5) */}
      <input type="hidden" value={form.recvSeq} readOnly />
      {/* userSeq — 저장(R5) 감사 귀속용. 세션값을 폼에 보존한다. */}
      <input type="hidden" value={userSeq} readOnly />

      {/* ── 거래처/담당 라인 (코드도움) ── */}
      <div className="flex flex-wrap gap-x-4 gap-y-3">
        <Field label="거래처">
          <CodeHelpInput code="cust" valueSeq={form.cust.seq} valueName={form.cust.name} onPick={setCode("cust")} placeholder="거래처" />
        </Field>
        <Field label="Buyer">
          <CodeHelpInput code="cust" valueSeq={form.buyer.seq} valueName={form.buyer.name} onPick={setCode("buyer")} placeholder="Buyer" />
        </Field>
        <Field label="소유자">
          <CodeHelpInput code="dvplace" valueSeq={form.owner.seq} valueName={form.owner.name} onPick={setCode("owner")} placeholder="소유자" />
        </Field>
        <Field label="프로젝트">
          <CodeHelpInput code="project" valueSeq={form.project.seq} valueName={form.project.name} onPick={setCode("project")} placeholder="프로젝트" />
        </Field>
      </div>

      {/* ── 접수/담당 부서·사원 ── */}
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-3">
        <Field label="접수부서">
          <CodeHelpInput code="dept" valueSeq={form.recvDept.seq} valueName={form.recvDept.name} onPick={setCode("recvDept")} placeholder="접수부서" />
        </Field>
        <Field label="접수사원">
          <CodeHelpInput code="emp" valueSeq={form.recvEmp.seq} valueName={form.recvEmp.name} onPick={setCode("recvEmp")} placeholder="접수사원" />
        </Field>
        <Field label="담당부서">
          <CodeHelpInput code="dept" valueSeq={form.dept.seq} valueName={form.dept.name} onPick={setCode("dept")} placeholder="담당부서" />
        </Field>
        <Field label="담당사원">
          <CodeHelpInput code="emp" valueSeq={form.emp.seq} valueName={form.emp.name} onPick={setCode("emp")} placeholder="담당사원" />
        </Field>
      </div>

      {/* ── 품목/기종·Lot/장비 ── */}
      <div className="mt-3 flex flex-wrap items-end gap-x-4 gap-y-3">
        <Field label="품목">
          <CodeHelpInput code="item" valueSeq={form.item.seq} valueName={form.item.name} onPick={onPickItem} placeholder="품목" />
        </Field>
        <Field label="품번">
          <input className={`${RO_CLS} w-[140px]`} value={form.itemNo} readOnly tabIndex={-1} />
        </Field>
        <Field label="품명">
          <input className={`${RO_CLS} w-[180px]`} value={form.itemName} readOnly tabIndex={-1} />
        </Field>
        <Field label="규격">
          <input className={`${RO_CLS} w-[160px]`} value={form.spec} readOnly tabIndex={-1} />
        </Field>
        <Field label="기종/Lot">
          {/* lot 은 선택된 품목(ItemSeq)을 param1 로 넘겨야 목록이 나온다(F 계약). */}
          <CodeHelpInput
            code="lot"
            valueSeq={form.lot.seq}
            valueName={form.lot.name}
            onPick={setCode("lot")}
            params={{ param1: form.item.seq }}
            disabled={form.item.seq <= 0}
            placeholder={form.item.seq > 0 ? "기종/Lot" : "품목 먼저"}
          />
        </Field>
        <Field label="장비">
          <CodeHelpInput code="tool" valueSeq={form.tool.seq} valueName={form.tool.name} onPick={setCode("tool")} placeholder="장비" />
        </Field>
        <Field label="호기(SerialNo)">
          {/* _TSIASCustRecv.SerialNo NOT NULL·max 20자(운영 sys.columns 실측) — 저장 필수 */}
          <input
            className={`${DATE_CLS} w-[140px]`}
            value={form.serialNo}
            onChange={setStr("serialNo")}
            maxLength={20}
            placeholder="호기 번호"
          />
        </Field>
      </div>

      {/* ── AS 대/중/소 (종속콤보) ── */}
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-3">
        <Field label="AS대분류">
          <DependentCombo level={1} valueSeq={form.ashClass.seq} onChange={onPickAsh} width={170} />
        </Field>
        <Field label="AS중분류">
          <DependentCombo level={2} parentSeq={form.ashClass.seq} valueSeq={form.asmClass.seq} onChange={onPickAsm} width={170} />
        </Field>
        <Field label="AS소분류">
          <DependentCombo level={3} parentSeq={form.asmClass.seq} valueSeq={form.aslClass.seq} onChange={setCode("aslClass")} width={170} />
        </Field>
      </div>

      {/* ── 고정콤보(minor) ── */}
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-3">
        <Field label="내수/수출">
          <CodeCombo table="S" major={8918} valueSeq={form.smExpKind.seq} onChange={setCode("smExpKind")} width={140} />
        </Field>
        <Field label="유무상">
          <CodeCombo table="S" major={1061} valueSeq={form.chargeType.seq} onChange={setCode("chargeType")} width={140} />
        </Field>
        <Field label="보증형태">
          <CodeCombo table="U" major={2000098} valueSeq={form.umGuarantType.seq} onChange={setCode("umGuarantType")} width={140} />
        </Field>
        <Field label="작업점">
          <CodeCombo table="U" major={2000025} valueSeq={form.workProcAreaCd.seq} onChange={setCode("workProcAreaCd")} width={140} />
        </Field>
        <Field label="인도조건">
          <CodeCombo table="U" major={2000045} valueSeq={form.delvConditionCd.seq} onChange={setCode("delvConditionCd")} width={140} />
        </Field>
        <Field label="접수형태">
          <CodeCombo table="U" major={2000023} valueSeq={form.asProcCd.seq} onChange={setCode("asProcCd")} width={140} />
        </Field>
        {/* BizUnit — _SCACodeHelpBizUnit lookup(DML-0 실측, R5 등재) 기반 콤보. 저장 필수. */}
        <Field label="사업부문">
          <LookupCombo code="bizunit" valueSeq={form.bizUnit.seq} onChange={setCode("bizUnit")} width={140} />
        </Field>
      </div>

      {/* ── 일자/시간 (비-코드) ── */}
      <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-4">
        <Field label="접수일자">
          <input type="date" className={DATE_CLS} value={form.recvDate} onChange={setStr("recvDate")} />
        </Field>
        <Field label="접수시간">
          <input type="time" className={DATE_CLS} value={form.recvTime} onChange={setStr("recvTime")} />
        </Field>
        <Field label="요청일자">
          <input type="date" className={DATE_CLS} value={form.reqDate} onChange={setStr("reqDate")} />
        </Field>
        <Field label="요청시간">
          <input type="time" className={DATE_CLS} value={form.reqTime} onChange={setStr("reqTime")} />
        </Field>
        <Field label="Invoice일자">
          <input type="date" className={DATE_CLS} value={form.invoiceDate} onChange={setStr("invoiceDate")} />
        </Field>
        <Field label="완료예정일">
          <input type="date" className={DATE_CLS} value={form.finishExpDate} onChange={setStr("finishExpDate")} />
        </Field>
        <Field label="보증시작일">
          <input type="date" className={DATE_CLS} value={form.assureDateFr} onChange={setStr("assureDateFr")} />
        </Field>
        <Field label="보증종료일">
          <input type="date" className={DATE_CLS} value={form.assureDateTo} onChange={setStr("assureDateTo")} />
        </Field>
        <Field label="판매일자(Buyer)">
          <input type="date" className={DATE_CLS} value={form.buyerSellDate} onChange={setStr("buyerSellDate")} />
        </Field>
        <Field label="고장일자">
          <input type="date" className={DATE_CLS} value={form.failDate} onChange={setStr("failDate")} />
        </Field>
        <Field label="클레임일자">
          <input type="date" className={DATE_CLS} value={form.claimedDate} onChange={setStr("claimedDate")} />
        </Field>
      </div>

      {/* ── 요청자/기타 스칼라 (비-코드) ── */}
      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-4">
        <Field label="요청자">
          <input className={DATE_CLS} value={form.reqName} onChange={setStr("reqName")} maxLength={100} />
        </Field>
        <Field label="연락처">
          <input className={DATE_CLS} value={form.reqCall} onChange={setStr("reqCall")} maxLength={100} />
        </Field>
        <Field label="접수명">
          <input className={DATE_CLS} value={form.recvName} onChange={setStr("recvName")} maxLength={100} />
        </Field>
        <Field label="주소">
          <input className={DATE_CLS} value={form.address} onChange={setStr("address")} />
        </Field>
        <Field label="ProcSeq">
          <input className={DATE_CLS} value={form.procSeq} onChange={setStr("procSeq")} inputMode="numeric" />
        </Field>
        <Field label="InOutType">
          <input className={DATE_CLS} value={form.inOutType} onChange={setStr("inOutType")} inputMode="numeric" />
        </Field>
        <Field label="SourceKeySeq">
          <input className={DATE_CLS} value={form.sourceKeySeq} onChange={setStr("sourceKeySeq")} inputMode="numeric" />
        </Field>
        <Field label="SourceKeySerl">
          <input className={DATE_CLS} value={form.sourceKeySerl} onChange={setStr("sourceKeySerl")} inputMode="numeric" />
        </Field>
      </div>

      {/* ── 마스터 메모탭 3 (비고/현상/점검) — R2 ── */}
      <div className="mt-4">
        <span className="mb-1 block text-[11px] font-bold text-[#5b6b7c]">메모</span>
        <ReceptionMemoTabs
          tabs={MASTER_MEMO_TABS}
          values={{ remark: form.remark, asState: form.asState, asCheck: form.asCheck }}
          onChange={onMemoChange}
          ariaLabel="마스터 메모"
        />
      </div>

      {/* ── 하단 탭 스트립 6 — R2 는 "신품교체"만 기능화, 나머지는 자리(R3~R4) ── */}
      <div className="mt-4" role="tablist" aria-label="하단 상세 탭">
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
                title={
                  t === "신품교체"
                    ? "신품교체 메모"
                    : t === "추가정보"
                      ? "호기/사양 단건"
                      : t === "판매이력조회"
                        ? "조회 전용(데이터소스 미확정)"
                        : t === "첨부파일관리"
                          ? "파일첨부(업로드 백엔드 미배선)"
                          : "입력 그리드(저장 R5 이월)"
                }
              >
                {t}
              </button>
            );
          })}
        </div>
        <div className="rounded-b-[3px] rounded-tr-[3px] border border-[#d8e0e9] bg-white px-3 py-3">
          {bottomTab === "추가정보" ? (
            <ReceptionExtraInfoTab
              values={{
                suffName: form.suffName,
                hogi: form.hogi,
                workOilCapa1: form.workOilCapa1,
                workOilCapa2: form.workOilCapa2,
                workPress: form.workPress,
                accGasPress: form.accGasPress,
                bhCasPress1: form.bhCasPress1,
                bhCasPress2: form.bhCasPress2,
                reliefPress: form.reliefPress,
                useTime: form.useTime,
                zipCD: form.zipCD,
              }}
              onChange={onExtraChange}
            />
          ) : bottomTab === "신품교체" ? (
            <NewPartsReplaceTab
              values={{
                researchComment: form.researchComment,
                qcComment: form.qcComment,
                branchComment: form.branchComment,
                confComment: form.confComment,
              }}
              onChange={onMemoChange}
            />
          ) : bottomTab === "판매이력조회" ? (
            <SalesHistoryTab
              custSeq={form.cust.seq}
              serialNo={form.serialNo}
              lotNo={form.lot.name}
              bizUnit={form.bizUnit.seq}
            />
          ) : bottomTab === "출고요청부품" ? (
            <ShipReqPartsTab rows={shipReqRows} onChange={setShipReqRows} />
          ) : bottomTab === "딜러요청부품" ? (
            <DealerReqPartsTab rows={dealerReqRows} onChange={setDealerReqRows} />
          ) : bottomTab === "첨부파일관리" ? (
            <ReceptionAttachTab />
          ) : (
            <div className="py-4 text-center text-[12px] text-[#9aa6b2]">
              {bottomTab}
            </div>
          )}
        </div>
      </div>

      {/* ── 저장(A/U)·삭제(D) — Check→Save 2단 EXEC 위임. 게이트 OFF 동안 403. ── */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void onSave()}
          disabled={saving}
          className="h-[30px] rounded-[3px] px-5 text-[13px] font-bold text-white disabled:opacity-60"
          style={{ backgroundColor: "#1d2f44" }}
          title={form.recvSeq > 0 ? "기존 접수 수정 저장(WorkingTag=U)" : "신규 접수 저장(WorkingTag=A)"}
        >
          {saving ? "저장중…" : form.recvSeq > 0 ? "수정 저장" : "저장"}
        </button>
        {form.recvSeq > 0 && (
          <button
            type="button"
            onClick={() => void onDelete()}
            disabled={saving}
            className="h-[30px] rounded-[3px] border border-[#e6b3b3] px-4 text-[13px] font-bold text-[#b4453e] hover:bg-[#fbeeee] disabled:opacity-60"
            title="접수 삭제(WorkingTag=D) — 연결 처리/정비지시가 있으면 원 Check가 차단"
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
            신규 접수(WorkingTag=A) 전용 — 쓰기 게이트 개방 전에는 403(조회 전용) 응답이
            정상입니다.
          </span>
        )}
      </div>
    </div>
  );
}
