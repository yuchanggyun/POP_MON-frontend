"use client";
// app/(protected)/svc/reception/Client.tsx
// 서비스접수 (PgmSeq 2000040) 조회 + 접수입력(쓰기 게이트 OFF) 웹 재현.
// 원 SP evdm_SSIASCustRecvQuery/evdm_SSIASCustRecvItemQuery는 RecvSeq 단건 조회 전용
// (목록화면 reception-inquiry에서 Jump하는 계약) — 이 화면도 RecvSeq로 기존 접수를 불러온다.
// 신규 접수 입력 UI는 존재하나 저장은 svc-phase2-recipe STEP D에 따라 게이트로 차단되어 있다.

import { useCallback, useState } from "react";
import {
  fetchReception,
  saveReception,
  type ReceptionItem,
  type ReceptionMaster,
  type ReceptionSaveInput,
} from "./_lib/api";

const LABEL_CLS =
  "shrink-0 text-[11px] font-bold uppercase tracking-[0.06em] text-[#5b6b7c]";
const INPUT_CLS =
  "h-[30px] rounded-[3px] border border-[#c3cedb] bg-white px-2 text-[13px] text-[#1c2b3a] outline-none transition-colors focus:border-[#1e5fb4] focus:ring-2 focus:ring-[#1e5fb4]/15 disabled:cursor-not-allowed disabled:bg-[#f2f4f7] disabled:text-[#9aa6b2]";
const TH_CLS =
  "sticky top-0 z-10 whitespace-nowrap border border-[#c9d4e0] bg-[#eef3f8] px-2 py-1.5 text-[11.5px] font-bold text-[#33445a]";
const TD_CLS = "whitespace-nowrap border border-[#e1e7ee] px-2 py-1 text-[12px]";
const FIELD_LABEL_CLS = "text-[11px] font-bold text-[#5b6b7c]";
const FIELD_VALUE_CLS = "text-[13px] text-[#1c2b3a]";

function text(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return "";
  return String(v);
}

const MASTER_FIELDS: { key: keyof ReceptionMaster; label: string }[] = [
  { key: "RecvNo", label: "접수번호" },
  { key: "RecvDate", label: "접수일자" },
  { key: "RecvTime", label: "접수시간" },
  { key: "RecvDeptName", label: "접수부서" },
  { key: "RecvEmpName", label: "접수담당자" },
  { key: "ASHClassName", label: "AS대분류" },
  { key: "ASMClassName", label: "AS중분류" },
  { key: "ASLClassName", label: "AS소분류" },
  { key: "CustName", label: "거래처" },
  { key: "Owner", label: "소유주" },
  { key: "ReqName", label: "요청자" },
  { key: "ReqCall", label: "연락처" },
  { key: "ReqDate", label: "요청일자" },
  { key: "ReqTime", label: "요청시간" },
  { key: "DeptName", label: "담당부서" },
  { key: "EmpName", label: "담당자" },
  { key: "ChargeTypeName", label: "처리구분" },
  { key: "PJTName", label: "프로젝트" },
  { key: "BizUnitName", label: "사업부문" },
  { key: "ItemNo", label: "품번" },
  { key: "ItemName", label: "품명" },
  { key: "Spec", label: "규격" },
  { key: "LotNo", label: "LotNo" },
  { key: "SerialNo", label: "호기(SerialNo)" },
  { key: "RecvName", label: "접수명" },
  { key: "DVPlaceName", label: "납품처" },
  { key: "DVPlaceAddr", label: "납품처주소" },
  { key: "Address", label: "주소" },
  { key: "DelvConditionName", label: "인도조건" },
  { key: "UMGuarantTypeName", label: "보증구분" },
  { key: "SMExpKindName", label: "비용구분" },
  { key: "FinishExpDate", label: "완료예정일" },
  { key: "AssureDateFr", label: "보증시작일" },
  { key: "AssureDateTo", label: "보증종료일" },
  { key: "UseDay", label: "사용일수" },
  { key: "Remark", label: "비고" },
];

const ITEM_COLUMNS: { key: keyof ReceptionItem; label: string }[] = [
  { key: "SuffName", label: "호기접미" },
  { key: "Hogi", label: "호기" },
  { key: "WorkOilCapa1", label: "작동유용량1" },
  { key: "WorkOilCapa2", label: "작동유용량2" },
  { key: "WorkPress", label: "작동압" },
  { key: "AccGasPress", label: "축압기가스압" },
  { key: "BHCasPress1", label: "붐실린더압1" },
  { key: "BHCasPress2", label: "붐실린더압2" },
  { key: "ReliefPress", label: "릴리프압" },
  { key: "UseTime", label: "사용시간" },
  { key: "ZipCD", label: "우편번호" },
];

type ReceptionDraft = {
  custSeq: string;
  ashClass: string;
  asmClass: string;
  aslClass: string;
  recvDate: string;
  recvTime: string;
  recvDeptSeq: string;
  recvEmpSeq: string;
  reqDate: string;
  reqTime: string;
  reqName: string;
  reqCall: string;
  deptSeq: string;
  empSeq: string;
  chargeType: string;
  itemSeq: string;
  serialNo: string;
  asState: string;
  bizUnit: string;
  lotNo: string;
  remark: string;
};

const emptyDraft: ReceptionDraft = {
  custSeq: "",
  ashClass: "",
  asmClass: "",
  aslClass: "",
  recvDate: "",
  recvTime: "",
  recvDeptSeq: "",
  recvEmpSeq: "",
  reqDate: "",
  reqTime: "",
  reqName: "",
  reqCall: "",
  deptSeq: "",
  empSeq: "",
  chargeType: "",
  itemSeq: "",
  serialNo: "",
  asState: "",
  bizUnit: "",
  lotNo: "",
  remark: "",
};

/** ReceptionWriteRepository.REQUIRED_KEYS(백엔드)와 1:1 대응 — lotNo 포함 전부 필수. */
const REQUIRED_DRAFT_FIELDS: { key: keyof ReceptionDraft; label: string }[] = [
  { key: "custSeq", label: "거래처(CustSeq)" },
  { key: "ashClass", label: "AS대분류" },
  { key: "asmClass", label: "AS중분류" },
  { key: "aslClass", label: "AS소분류" },
  { key: "recvDate", label: "접수일자" },
  { key: "recvTime", label: "접수시간" },
  { key: "recvDeptSeq", label: "접수부서(DeptSeq)" },
  { key: "recvEmpSeq", label: "접수담당자(EmpSeq)" },
  { key: "reqDate", label: "요청일자" },
  { key: "reqTime", label: "요청시간" },
  { key: "reqName", label: "요청자" },
  { key: "reqCall", label: "연락처" },
  { key: "deptSeq", label: "담당부서(DeptSeq)" },
  { key: "empSeq", label: "담당자(EmpSeq)" },
  { key: "chargeType", label: "처리구분" },
  { key: "itemSeq", label: "품목(ItemSeq)" },
  { key: "serialNo", label: "호기(SerialNo)" },
  { key: "asState", label: "AS상태" },
  { key: "bizUnit", label: "사업부문" },
  { key: "lotNo", label: "LotNo (트리거 NOT NULL — 필수)" },
];

export default function ReceptionClient({ userSeq }: { userSeq: number }) {
  const [recvSeqInput, setRecvSeqInput] = useState("");
  const [master, setMaster] = useState<ReceptionMaster | null>(null);
  const [items, setItems] = useState<ReceptionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  const [draft, setDraft] = useState<ReceptionDraft>(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveOk, setSaveOk] = useState<string | null>(null);

  const setDraftField =
    (key: keyof ReceptionDraft) => (e: React.ChangeEvent<HTMLInputElement>) => {
      setDraft((d) => ({ ...d, [key]: e.target.value }));
    };

  const onSave = useCallback(async () => {
    const missing = REQUIRED_DRAFT_FIELDS.filter((f) => draft[f.key].trim() === "");
    if (missing.length > 0) {
      setSaveError(`필수 입력 누락: ${missing.map((f) => f.label).join(", ")}`);
      return;
    }
    setSaving(true);
    setSaveError(null);
    setSaveOk(null);
    try {
      const payload: ReceptionSaveInput = {
        custSeq: Number(draft.custSeq),
        ashClass: Number(draft.ashClass),
        asmClass: Number(draft.asmClass),
        aslClass: Number(draft.aslClass),
        recvDate: draft.recvDate.replaceAll("-", ""),
        recvTime: draft.recvTime.replaceAll(":", ""),
        recvDeptSeq: Number(draft.recvDeptSeq),
        recvEmpSeq: Number(draft.recvEmpSeq),
        reqDate: draft.reqDate.replaceAll("-", ""),
        reqTime: draft.reqTime.replaceAll(":", ""),
        reqName: draft.reqName,
        reqCall: draft.reqCall,
        deptSeq: Number(draft.deptSeq),
        empSeq: Number(draft.empSeq),
        chargeType: Number(draft.chargeType),
        itemSeq: Number(draft.itemSeq),
        serialNo: draft.serialNo,
        asState: draft.asState,
        bizUnit: Number(draft.bizUnit),
        lotNo: draft.lotNo,
        ...(draft.remark.trim() ? { remark: draft.remark.trim() } : {}),
      };
      const result = await saveReception(payload, userSeq);
      setSaveOk(`저장되었습니다 (RecvSeq=${result.recvSeq}, RecvNo=${result.recvNo})`);
      setDraft(emptyDraft);
    } catch (e: unknown) {
      setSaveError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }, [draft, userSeq]);

  const search = useCallback(async () => {
    if (!recvSeqInput.trim()) {
      setError("접수번호(RecvSeq)를 입력해 주세요");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await fetchReception(recvSeqInput.trim());
      setMaster(result.master);
      setItems(result.items);
      if (!result.master) setError("해당 RecvSeq의 접수 내역이 없습니다");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
      setMaster(null);
      setItems([]);
    } finally {
      setLoading(false);
      setSearched(true);
    }
  }, [recvSeqInput]);

  return (
    <div className="min-h-screen bg-[#f4f6fa] p-4">
      <div className="mx-auto max-w-[1400px] space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-[17px] font-extrabold text-[#26324a]">
            서비스접수
          </h1>
          <span className="text-[12px] text-[#7c8b9c]">
            {loading ? "조회중…" : master ? "조회됨" : ""}
          </span>
        </div>

        {/* 조회 조건 — RecvSeq(접수순번) 단건 조회 (원 SP 계약: 목록화면 Jump 전용) */}
        <div
          className="flex flex-wrap items-end gap-x-4 gap-y-2 rounded-[4px] border bg-white px-3 py-2.5"
          style={{ borderColor: "#d8e0e9" }}
        >
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLS}>접수순번(RecvSeq)</span>
            <input
              className={`${INPUT_CLS} w-[160px]`}
              value={recvSeqInput}
              placeholder="예: 12345"
              onChange={(e) => setRecvSeqInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void search()}
            />
          </label>
          <button
            type="button"
            className="h-[30px] rounded-[3px] px-5 text-[13px] font-bold text-white shadow-sm transition-colors disabled:opacity-60"
            style={{ backgroundColor: "#1d2f44" }}
            onClick={() => void search()}
            disabled={loading}
          >
            조회
          </button>
          <span className="text-[11px] text-[#7c8b9c]">
            ※ 원 화면은 서비스접수조회 목록에서 개별 건으로 이동(Jump)하는 상세화면입니다. 다른 검색조건은 원 SP에서도 사용되지 않습니다.
          </span>
        </div>

        {error && (
          <div className="rounded-lg border border-[#f3c1c1] bg-[#fdeaea] px-3 py-2 text-[12px] font-bold text-[#c22525]">
            {error}
          </div>
        )}

        {/* 마스터 상세 */}
        <div
          className="rounded-[4px] border bg-white px-4 py-3 shadow-[0_1px_3px_rgba(22,34,47,.08)]"
          style={{ borderColor: "#c2cdd9" }}
        >
          <div className="mb-2 text-[13px] font-bold text-[#26324a]">접수 정보</div>
          {master ? (
            <div className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3 lg:grid-cols-4">
              {MASTER_FIELDS.map((f) => (
                <div key={String(f.key)} className="flex flex-col gap-0.5">
                  <span className={FIELD_LABEL_CLS}>{f.label}</span>
                  <span className={FIELD_VALUE_CLS}>
                    {text(master[f.key] as string | number | null | undefined) || "-"}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="px-2 py-6 text-center text-[13px] text-[#7c8b9c]">
              {searched ? "조회 결과 없음" : "접수순번을 입력해 조회해 주세요"}
            </div>
          )}
        </div>

        {/* 시트(부가정보) */}
        {master && (
          <div
            className="overflow-auto rounded-[4px] border bg-white shadow-[0_1px_3px_rgba(22,34,47,.08)]"
            style={{ borderColor: "#c2cdd9" }}
          >
            <div className="px-4 pt-3 text-[13px] font-bold text-[#26324a]">부가정보(시트)</div>
            <table className="w-max min-w-full border-collapse p-3">
              <thead>
                <tr>
                  {ITEM_COLUMNS.map((c) => (
                    <th key={String(c.key)} className={TH_CLS}>
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.map((r, i) => (
                  <tr key={i} className="hover:bg-[#f3f7fb]">
                    {ITEM_COLUMNS.map((c) => (
                      <td key={String(c.key)} className={TD_CLS}>
                        {text(r[c.key] as string | number | null | undefined)}
                      </td>
                    ))}
                  </tr>
                ))}
                {items.length === 0 && (
                  <tr>
                    <td colSpan={ITEM_COLUMNS.length} className="px-3 py-4 text-center text-[12px] text-[#7c8b9c]">
                      부가정보 없음
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 신규 접수 입력 — 화면별 쓰기 게이트(SVC_WRITE_ENABLED_RECEPTION, 백엔드 Task E1).
            게이트 상태는 프론트가 알 수 없으므로 submit 후 403 응답으로만 판별한다. */}
        <div
          className="rounded-[4px] border bg-white px-4 py-3 shadow-[0_1px_3px_rgba(22,34,47,.08)]"
          style={{ borderColor: "#c2cdd9" }}
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[13px] font-bold text-[#26324a]">신규 접수 입력</span>
            <span className="rounded-full bg-[#fdeaea] px-2.5 py-0.5 text-[11px] font-bold text-[#c22525]">
              현재 서버 쓰기 게이트 OFF — 제출 시 403
            </span>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLS}>거래처(CustSeq)</span>
              <input
                className={`${INPUT_CLS} w-[130px]`}
                value={draft.custSeq}
                onChange={setDraftField("custSeq")}
                inputMode="numeric"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLS}>AS대분류</span>
              <input
                className={`${INPUT_CLS} w-[100px]`}
                value={draft.ashClass}
                onChange={setDraftField("ashClass")}
                inputMode="numeric"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLS}>AS중분류</span>
              <input
                className={`${INPUT_CLS} w-[100px]`}
                value={draft.asmClass}
                onChange={setDraftField("asmClass")}
                inputMode="numeric"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLS}>AS소분류</span>
              <input
                className={`${INPUT_CLS} w-[100px]`}
                value={draft.aslClass}
                onChange={setDraftField("aslClass")}
                inputMode="numeric"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLS}>접수일자</span>
              <input
                type="date"
                className={`${INPUT_CLS} w-[150px]`}
                value={draft.recvDate}
                onChange={setDraftField("recvDate")}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLS}>접수시간</span>
              <input
                type="time"
                className={`${INPUT_CLS} w-[110px]`}
                value={draft.recvTime}
                onChange={setDraftField("recvTime")}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLS}>접수부서(DeptSeq)</span>
              <input
                className={`${INPUT_CLS} w-[120px]`}
                value={draft.recvDeptSeq}
                onChange={setDraftField("recvDeptSeq")}
                inputMode="numeric"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLS}>접수담당자(EmpSeq)</span>
              <input
                className={`${INPUT_CLS} w-[120px]`}
                value={draft.recvEmpSeq}
                onChange={setDraftField("recvEmpSeq")}
                inputMode="numeric"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLS}>요청일자</span>
              <input
                type="date"
                className={`${INPUT_CLS} w-[150px]`}
                value={draft.reqDate}
                onChange={setDraftField("reqDate")}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLS}>요청시간</span>
              <input
                type="time"
                className={`${INPUT_CLS} w-[110px]`}
                value={draft.reqTime}
                onChange={setDraftField("reqTime")}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLS}>요청자</span>
              <input
                className={`${INPUT_CLS} w-[160px]`}
                value={draft.reqName}
                onChange={setDraftField("reqName")}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLS}>연락처</span>
              <input
                className={`${INPUT_CLS} w-[150px]`}
                value={draft.reqCall}
                onChange={setDraftField("reqCall")}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLS}>담당부서(DeptSeq)</span>
              <input
                className={`${INPUT_CLS} w-[120px]`}
                value={draft.deptSeq}
                onChange={setDraftField("deptSeq")}
                inputMode="numeric"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLS}>담당자(EmpSeq)</span>
              <input
                className={`${INPUT_CLS} w-[120px]`}
                value={draft.empSeq}
                onChange={setDraftField("empSeq")}
                inputMode="numeric"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLS}>처리구분</span>
              <input
                className={`${INPUT_CLS} w-[110px]`}
                value={draft.chargeType}
                onChange={setDraftField("chargeType")}
                inputMode="numeric"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLS}>품목(ItemSeq)</span>
              <input
                className={`${INPUT_CLS} w-[130px]`}
                value={draft.itemSeq}
                onChange={setDraftField("itemSeq")}
                inputMode="numeric"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLS}>호기(SerialNo)</span>
              <input
                className={`${INPUT_CLS} w-[130px]`}
                value={draft.serialNo}
                onChange={setDraftField("serialNo")}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLS}>AS상태</span>
              <input
                className={`${INPUT_CLS} w-[140px]`}
                value={draft.asState}
                onChange={setDraftField("asState")}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLS}>사업부문</span>
              <input
                className={`${INPUT_CLS} w-[100px]`}
                value={draft.bizUnit}
                onChange={setDraftField("bizUnit")}
                inputMode="numeric"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLS}>LotNo (필수)</span>
              <input
                className={`${INPUT_CLS} w-[150px]`}
                value={draft.lotNo}
                onChange={setDraftField("lotNo")}
                placeholder="트리거 NOT NULL"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLS}>비고</span>
              <input
                className={`${INPUT_CLS} w-[220px]`}
                value={draft.remark}
                onChange={setDraftField("remark")}
              />
            </label>
          </div>
          {saveError && (
            <div className="mt-3 rounded border border-[#f3c1c1] bg-[#fdeaea] px-3 py-2 text-[12px] font-bold text-[#c22525]">
              {saveError}
            </div>
          )}
          {saveOk && (
            <div className="mt-3 rounded border border-[#bfe3c8] bg-[#eafaf0] px-3 py-2 text-[12px] font-bold text-[#1c7a41]">
              {saveOk}
            </div>
          )}
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              className="h-[30px] rounded-[3px] px-5 text-[13px] font-bold text-white shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60"
              style={{ backgroundColor: "#1d2f44" }}
              onClick={() => void onSave()}
              disabled={saving}
            >
              {saving ? "저장 중…" : "저장"}
            </button>
            <span className="text-[11px] text-[#7c8b9c]">
              서버 쓰기 게이트(SVC_WRITE_ENABLED_RECEPTION)가 꺼져 있는 동안은 저장을 눌러도
              항상 403으로 거부됩니다.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
