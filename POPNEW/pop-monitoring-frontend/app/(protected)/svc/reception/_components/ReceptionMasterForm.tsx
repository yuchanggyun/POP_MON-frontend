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
// ⚠ 범위 경계
//   - 저장 배선(Check→Save→ItemSave 3단, EXEC 위임)은 R5. 여기서는 폼 상태만 관리하고
//     '저장' 버튼은 자리만(비활성) 둔다.
//   - 하단 탭 6개(추가정보 R3 / 첨부·판매이력·출고요청부품·딜러부품 R4 / 신품교체 R2)와
//     마스터 메모탭 3(비고/현상/점검 R2)은 각 태스크에서 배선. R4 입력 그리드 2종(출고요청/
//     딜러요청)은 저장 계약 미확정으로 UI+상태까지만(저장 R5), 판매이력·첨부는 데이터소스/
//     업로드 백엔드 미확정으로 UI만(각 탭 컴포넌트 concern 참조).
//   - 사업부문 BizUnit 은 `_TDABizUnit`(minor 아님)이라 F lookup/combo 미지원 → 후속으로
//     비활성 표기(추측 배선 금지, 보고 concern 참조).
import { useEffect, useState } from "react";
import CodeHelpInput from "../../_components/lookup/CodeHelpInput";
import CodeCombo from "../../_components/lookup/CodeCombo";
import DependentCombo from "../../_components/lookup/DependentCombo";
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

// 하단 탭 6 — R2 신품교체 · R3 추가정보 · R4 판매이력조회/출고요청부품/딜러요청부품/첨부파일
const BOTTOM_TABS = [
  "추가정보",
  "첨부파일관리",
  "판매이력조회",
  "출고요청부품",
  "신품교체",
  "딜러요청부품",
] as const;

export default function ReceptionMasterForm({ userSeq }: { userSeq: number }) {
  const [form, setForm] = useState<ReceptionForm>(EMPTY_FORM);
  const [bottomTab, setBottomTab] = useState<string>("신품교체");
  // R4 입력 그리드 — UI+상태만(저장 미연결, R5 이월). DataBlock1(마스터폼)과 별개의
  // (미확정) DataBlock 이므로 ReceptionForm 이 아니라 독립 상태로 둔다. 탭 전환에도 보존.
  const [shipReqRows, setShipReqRows] = useState<ShipReqPartRow[]>([]);
  const [dealerReqRows, setDealerReqRows] = useState<DealerReqPartRow[]>([]);

  // RecvDate 당일 기본 — 서버/클라이언트 시각차로 인한 hydration 불일치를 피하려면
  // 클라이언트 마운트 후에만 today 를 넣어야 한다(초기 HTML엔 빈 값). 이 규칙(effect 내 setState)
  // 은 이 hydration-safe 기본값 패턴에는 오탐이므로 국소 비활성.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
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

  return (
    <div
      className="rounded-[4px] border bg-white px-4 py-3 shadow-[0_1px_3px_rgba(22,34,47,.08)]"
      style={{ borderColor: "#c2cdd9" }}
    >
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[13px] font-bold text-[#26324a]">
          접수 입력 (마스터)
        </span>
        <div className="flex items-center gap-2">
          {/* 버튼: 자리만 — 후속(판매이력조회/최종보증정보) */}
          <button
            type="button"
            disabled
            className="h-[28px] rounded-[3px] border border-[#c3cedb] px-3 text-[12px] text-[#9aa6b2]"
            title="후속 태스크"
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
        {/* BizUnit — F 미지원(_TDABizUnit, minor 아님). 후속 배선 전까지 비활성. */}
        <Field label="사업부문">
          <input
            className={`${RO_CLS} w-[140px]`}
            value=""
            readOnly
            placeholder="후속(F 미지원)"
            title="_TDABizUnit 은 minor 코드가 아니라 F lookup/combo 미지원 — 후속 배선"
          />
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
          <input className={DATE_CLS} value={form.reqName} onChange={setStr("reqName")} />
        </Field>
        <Field label="연락처">
          <input className={DATE_CLS} value={form.reqCall} onChange={setStr("reqCall")} />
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
            <SalesHistoryTab />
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

      {/* ── 저장 버튼 — 자리만(R5에서 Check→Save→ItemSave 3단 배선) ── */}
      <div className="mt-4 flex items-center gap-2">
        <button
          type="button"
          disabled
          className="h-[30px] rounded-[3px] px-5 text-[13px] font-bold text-white opacity-60"
          style={{ backgroundColor: "#1d2f44" }}
          title="R5에서 저장 배선"
        >
          저장
        </button>
        <span className="text-[11px] text-[#7c8b9c]">
          저장 배선은 R5(EXEC 위임 Check→Save→ItemSave)에서 연결됩니다.
        </span>
      </div>
    </div>
  );
}
