"use client";
// app/(protected)/svc/reception/Client.tsx
// 서비스접수 (PgmSeq 2000040) 조회 + 접수입력(쓰기 게이트 OFF) 웹 재현.
// 원 SP evdm_SSIASCustRecvQuery/evdm_SSIASCustRecvItemQuery는 RecvSeq 단건 조회 전용
// (목록화면 reception-inquiry에서 Jump하는 계약) — 이 화면도 RecvSeq로 기존 접수를 불러온다.
// 신규 접수 입력 UI는 존재하나 저장은 svc-phase2-recipe STEP D에 따라 게이트로 차단되어 있다.

import { useCallback, useState } from "react";
import {
  fetchReception,
  type ReceptionItem,
  type ReceptionMaster,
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

export default function ReceptionClient() {
  const [recvSeqInput, setRecvSeqInput] = useState("");
  const [master, setMaster] = useState<ReceptionMaster | null>(null);
  const [items, setItems] = useState<ReceptionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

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

        {/* 신규 접수 입력 — 쓰기 게이트 OFF (svc-phase2-recipe STEP D). 저장 버튼은 항상 비활성. */}
        <div
          className="rounded-[4px] border bg-white px-4 py-3 shadow-[0_1px_3px_rgba(22,34,47,.08)]"
          style={{ borderColor: "#c2cdd9" }}
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[13px] font-bold text-[#26324a]">신규 접수 입력</span>
            <span className="rounded-full bg-[#fdeaea] px-2.5 py-0.5 text-[11px] font-bold text-[#c22525]">
              쓰기 비활성화 — 검증 대기 중
            </span>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLS}>요청자</span>
              <input className={`${INPUT_CLS} w-[160px]`} disabled placeholder="입력 비활성" />
            </label>
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLS}>연락처</span>
              <input className={`${INPUT_CLS} w-[150px]`} disabled placeholder="입력 비활성" />
            </label>
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLS}>거래처</span>
              <input className={`${INPUT_CLS} w-[180px]`} disabled placeholder="입력 비활성" />
            </label>
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLS}>품번</span>
              <input className={`${INPUT_CLS} w-[160px]`} disabled placeholder="입력 비활성" />
            </label>
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLS}>호기(SerialNo)</span>
              <input className={`${INPUT_CLS} w-[130px]`} disabled placeholder="입력 비활성" />
            </label>
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLS}>비고</span>
              <input className={`${INPUT_CLS} w-[220px]`} disabled placeholder="입력 비활성" />
            </label>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              className="h-[30px] cursor-not-allowed rounded-[3px] bg-[#9aa6b2] px-5 text-[13px] font-bold text-white"
              disabled
              title="쓰기 게이트 OFF — NET-ZERO 검증 후 개방 예정"
            >
              저장
            </button>
            <span className="text-[11px] text-[#7c8b9c]">
              저장 로직은 아직 구현되지 않았으며, 백엔드에서도 항상 거부(403)됩니다.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
