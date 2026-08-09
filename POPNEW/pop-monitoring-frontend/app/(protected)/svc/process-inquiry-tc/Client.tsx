"use client";
// app/(protected)/svc/process-inquiry-tc/Client.tsx
// 서비스처리조회TC (PgmSeq 2003325) 조회 웹 재현.
// 원 SP EVDM_SSIASCustProcQuery2는 process-inquiry(2002639)와 완전 동일(Svc=2000170/Meth=1) —
// _TCAPgmControls 조회조건도 두 화면이 1:1 동일해 DB 메타로는 TC 변형의 표시 차이를 판별할 수
// 없었다(레시피 STEP A 확인, process-inquiry-tc.repository.ts 헤더 참고). 조회 조건/데이터는
// 동일 계약으로 재현하고, 그리드는 실무상 유용한 컬럼 위주로 구성했다(표시만 TC).

import { useCallback, useState } from "react";
import { fetchProcessInquiryTc, type ProcessInquiryTcRow } from "./_lib/api";

const LABEL_CLS =
  "shrink-0 text-[11px] font-bold uppercase tracking-[0.06em] text-[#5b6b7c]";
const INPUT_CLS =
  "h-[30px] rounded-[3px] border border-[#c3cedb] bg-white px-2 text-[13px] text-[#1c2b3a] outline-none transition-colors focus:border-[#1e5fb4] focus:ring-2 focus:ring-[#1e5fb4]/15 disabled:cursor-not-allowed disabled:bg-[#f2f4f7] disabled:text-[#9aa6b2]";
const TH_CLS =
  "sticky top-0 z-10 whitespace-nowrap border border-[#c9d4e0] bg-[#eef3f8] px-2 py-1.5 text-[11.5px] font-bold text-[#33445a]";
const TD_CLS = "whitespace-nowrap border border-[#e1e7ee] px-2 py-1 text-[12px]";

function text(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return "";
  return String(v);
}

function todayStr(): string {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

// Phase 3 정책 — 기본 조회기간 최근 1개월(롤링) 통일
function monthAgoStr(): string {
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  return d.toISOString().slice(0, 10);
}

const COLUMNS: { key: keyof ProcessInquiryTcRow; label: string; w?: string }[] = [
  { key: "ProcNo", label: "처리번호", w: "w-[130px]" },
  { key: "ProcDate", label: "처리일", w: "w-[90px]" },
  { key: "ProcStateName", label: "처리상태", w: "w-[90px]" },
  { key: "CustName", label: "거래처", w: "w-[160px]" },
  { key: "RecvNo", label: "접수번호", w: "w-[130px]" },
  { key: "ItemNo", label: "품번", w: "w-[120px]" },
  { key: "ItemName", label: "품명", w: "w-[160px]" },
  { key: "Spec", label: "규격", w: "w-[100px]" },
  { key: "SerialNo", label: "호기(SerialNo)", w: "w-[100px]" },
  { key: "LotNo", label: "기종", w: "w-[100px]" },
  { key: "ProcDeptName", label: "처리부서", w: "w-[100px]" },
  { key: "ProcEmpName", label: "처리사원", w: "w-[90px]" },
  { key: "BizUnitName", label: "사업부문", w: "w-[100px]" },
  { key: "SMExpKindName", label: "내수/수출", w: "w-[80px]" },
  { key: "UMGuarantTypeName", label: "보증형태", w: "w-[90px]" },
  { key: "ASProcName", label: "접수형태", w: "w-[90px]" },
  { key: "PJTName", label: "프로젝트", w: "w-[120px]" },
  { key: "ASState", label: "처리내용", w: "w-[220px]" },
  { key: "ASMeasure", label: "조치내용", w: "w-[220px]" },
  { key: "Remark", label: "비고", w: "w-[160px]" },
];

type FilterState = {
  procNo: string;
  serialNo: string;
  itemNo: string;
  itemName: string;
  recvNo: string;
  lotNo: string;
  procDateFrom: string;
  procDateTo: string;
  custSeq: string;
  procDeptSeq: string;
  procEmpSeq: string;
  pjtSeq: string;
  bizUnit: string;
  smExpKind: string;
  umGuarantType: string;
  asProcCd: string;
};

const INITIAL_FILTERS: FilterState = {
  procNo: "",
  serialNo: "",
  itemNo: "",
  itemName: "",
  recvNo: "",
  lotNo: "",
  procDateFrom: monthAgoStr(),
  procDateTo: todayStr(),
  custSeq: "",
  procDeptSeq: "",
  procEmpSeq: "",
  pjtSeq: "",
  bizUnit: "",
  smExpKind: "",
  umGuarantType: "",
  asProcCd: "",
};

export default function ProcessInquiryTcClient() {
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [rows, setRows] = useState<ProcessInquiryTcRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  const setField = useCallback(
    (key: keyof FilterState) => (e: React.ChangeEvent<HTMLInputElement>) => {
      setFilters((prev) => ({ ...prev, [key]: e.target.value }));
    },
    [],
  );

  const search = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchProcessInquiryTc(filters);
      setRows(result.rows);
      setTotal(result.total);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
      setRows([]);
      setTotal(0);
    } finally {
      setLoading(false);
      setSearched(true);
    }
  }, [filters]);

  return (
    <div className="min-h-screen bg-[#f4f6fa] p-4">
      <div className="mx-auto max-w-[1600px] space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-[17px] font-extrabold text-[#26324a]">
            서비스처리조회TC
          </h1>
          <span className="text-[12px] text-[#7c8b9c]">
            {loading ? "조회중…" : searched ? `${total}건` : ""}
          </span>
        </div>

        {/* 조회 조건 — process-inquiry(2002639)와 동일 계약(원 SP 동일) */}
        <div
          className="flex flex-wrap items-end gap-x-3 gap-y-2 rounded-[4px] border bg-white px-3 py-2.5"
          style={{ borderColor: "#d8e0e9" }}
        >
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLS}>처리번호</span>
            <input
              className={`${INPUT_CLS} w-[130px]`}
              value={filters.procNo}
              onChange={setField("procNo")}
              onKeyDown={(e) => e.key === "Enter" && void search()}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLS}>접수번호</span>
            <input
              className={`${INPUT_CLS} w-[130px]`}
              value={filters.recvNo}
              onChange={setField("recvNo")}
              onKeyDown={(e) => e.key === "Enter" && void search()}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLS}>호기(SerialNo)</span>
            <input
              className={`${INPUT_CLS} w-[120px]`}
              value={filters.serialNo}
              onChange={setField("serialNo")}
              onKeyDown={(e) => e.key === "Enter" && void search()}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLS}>기종(LotNo)</span>
            <input
              className={`${INPUT_CLS} w-[120px]`}
              value={filters.lotNo}
              onChange={setField("lotNo")}
              onKeyDown={(e) => e.key === "Enter" && void search()}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLS}>품번</span>
            <input
              className={`${INPUT_CLS} w-[130px]`}
              value={filters.itemNo}
              onChange={setField("itemNo")}
              onKeyDown={(e) => e.key === "Enter" && void search()}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLS}>품명</span>
            <input
              className={`${INPUT_CLS} w-[150px]`}
              value={filters.itemName}
              onChange={setField("itemName")}
              onKeyDown={(e) => e.key === "Enter" && void search()}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLS}>처리일(From)</span>
            <input
              type="date"
              className={`${INPUT_CLS} w-[150px]`}
              value={filters.procDateFrom}
              onChange={setField("procDateFrom")}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLS}>처리일(To)</span>
            <input
              type="date"
              className={`${INPUT_CLS} w-[150px]`}
              value={filters.procDateTo}
              onChange={setField("procDateTo")}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLS}>거래처(CustSeq)</span>
            <input
              className={`${INPUT_CLS} w-[100px]`}
              value={filters.custSeq}
              onChange={setField("custSeq")}
              placeholder="숫자"
              onKeyDown={(e) => e.key === "Enter" && void search()}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLS}>처리부서(DeptSeq)</span>
            <input
              className={`${INPUT_CLS} w-[100px]`}
              value={filters.procDeptSeq}
              onChange={setField("procDeptSeq")}
              placeholder="숫자"
              onKeyDown={(e) => e.key === "Enter" && void search()}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLS}>처리사원(EmpSeq)</span>
            <input
              className={`${INPUT_CLS} w-[100px]`}
              value={filters.procEmpSeq}
              onChange={setField("procEmpSeq")}
              placeholder="숫자"
              onKeyDown={(e) => e.key === "Enter" && void search()}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLS}>프로젝트(PJTSeq)</span>
            <input
              className={`${INPUT_CLS} w-[100px]`}
              value={filters.pjtSeq}
              onChange={setField("pjtSeq")}
              placeholder="숫자"
              onKeyDown={(e) => e.key === "Enter" && void search()}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLS}>사업부문(BizUnit)</span>
            <input
              className={`${INPUT_CLS} w-[100px]`}
              value={filters.bizUnit}
              onChange={setField("bizUnit")}
              placeholder="숫자"
              onKeyDown={(e) => e.key === "Enter" && void search()}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLS}>내수/수출</span>
            <input
              className={`${INPUT_CLS} w-[100px]`}
              value={filters.smExpKind}
              onChange={setField("smExpKind")}
              placeholder="코드"
              onKeyDown={(e) => e.key === "Enter" && void search()}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLS}>보증형태</span>
            <input
              className={`${INPUT_CLS} w-[100px]`}
              value={filters.umGuarantType}
              onChange={setField("umGuarantType")}
              placeholder="코드"
              onKeyDown={(e) => e.key === "Enter" && void search()}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL_CLS}>접수형태</span>
            <input
              className={`${INPUT_CLS} w-[100px]`}
              value={filters.asProcCd}
              onChange={setField("asProcCd")}
              placeholder="코드"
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
        </div>

        {error && (
          <div className="rounded-lg border border-[#f3c1c1] bg-[#fdeaea] px-3 py-2 text-[12px] font-bold text-[#c22525]">
            {error}
          </div>
        )}

        <div
          className="overflow-auto rounded-[4px] border bg-white shadow-[0_1px_3px_rgba(22,34,47,.08)]"
          style={{ borderColor: "#c2cdd9", maxHeight: "70vh" }}
        >
          <table className="w-max min-w-full border-collapse">
            <thead>
              <tr>
                {COLUMNS.map((c) => (
                  <th key={String(c.key)} className={`${TH_CLS} ${c.w ?? ""}`}>
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.ProcSeq} className="hover:bg-[#f3f7fb]">
                  {COLUMNS.map((c) => (
                    <td key={String(c.key)} className={TD_CLS}>
                      {text(r[c.key] as string | number | null | undefined)}
                    </td>
                  ))}
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td
                    colSpan={COLUMNS.length}
                    className="px-3 py-6 text-center text-[13px] text-[#7c8b9c]"
                  >
                    {loading
                      ? "조회중…"
                      : searched
                        ? "조회 결과 없음"
                        : "조회 조건을 입력하고 조회 버튼을 눌러 주세요"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
