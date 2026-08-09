// app/(protected)/svc/process-cost-inquiry/Client.tsx
// 서비스처리비용조회 (원화면 PgmSeq 2002628, 원SP evdm_SSIASCustProcCostQuery EXEC 재현)
// 조회전용(write=N). 검색조건 + 결과 그리드.

"use client";

import { useCallback, useEffect, useState } from "react";
import {
  fetchProcessCostInquiry,
  type ProcessCostInquiryFilters,
  type ProcessCostRow,
} from "./_lib/api";

function ymd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}${m}${day}`;
}
function toDateInput(v: string): string {
  // YYYYMMDD -> YYYY-MM-DD (input[type=date])
  return v.length === 8 ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}` : v;
}
function fromDateInput(v: string): string {
  // YYYY-MM-DD -> YYYYMMDD
  return v.replaceAll("-", "");
}
// Phase 3 정책 — 기본 조회기간 최근 1개월(롤링) 통일(기존 90일 → 1개월)
function defaultFrom(): string {
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  return ymd(d);
}
function defaultTo(): string {
  return ymd(new Date());
}
function fmtNum(v: number | null | undefined): string {
  return v == null ? "" : v.toLocaleString();
}

const COLUMNS: { key: keyof ProcessCostRow; label: string; num?: boolean }[] = [
  { key: "ProcDate", label: "처리일자" },
  { key: "RecvNo", label: "접수번호" },
  { key: "ProcNo", label: "처리번호" },
  { key: "CustName", label: "거래처" },
  { key: "ItemNo", label: "품번" },
  { key: "ItemName", label: "품목명" },
  { key: "SerialNo", label: "Serial" },
  { key: "LotNo", label: "Lot" },
  { key: "Qty", label: "수량", num: true },
  { key: "UnitName", label: "단위" },
  { key: "Price", label: "단가", num: true },
  { key: "CurAmt", label: "금액", num: true },
  { key: "CurVat", label: "부가세", num: true },
  { key: "TotalAmt", label: "합계", num: true },
  { key: "UMCostTypeName", label: "비용유형" },
  { key: "SMChargeTypeName", label: "부담구분" },
  { key: "OutTypeName", label: "처리구분" },
  { key: "DeptName", label: "부서" },
  { key: "EmpName", label: "담당자" },
  { key: "BizUnitName", label: "사업부" },
  { key: "ProgressStatus", label: "진행상태" },
  { key: "CfmStatus", label: "결재상태" },
];

export default function Client() {
  const [procDateFr, setProcDateFr] = useState(defaultFrom());
  const [procDateTo, setProcDateTo] = useState(defaultTo());
  const [procNo, setProcNo] = useState("");
  const [recvNo, setRecvNo] = useState("");
  const [itemName, setItemName] = useState("");
  const [itemNo, setItemNo] = useState("");
  const [serialNo, setSerialNo] = useState("");
  const [lotNo, setLotNo] = useState("");
  const [includeCost, setIncludeCost] = useState(false);

  const [rows, setRows] = useState<ProcessCostRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const search = useCallback(async () => {
    setLoading(true);
    setError(null);
    const filters: ProcessCostInquiryFilters = {
      procDateFr,
      procDateTo,
      procNo,
      recvNo,
      itemName,
      itemNo,
      serialNo,
      lotNo,
      includeCost,
    };
    try {
      const result = await fetchProcessCostInquiry(filters);
      setRows(result.rows);
      setTotal(result.total);
    } catch (e) {
      setRows([]);
      setTotal(0);
      setError(e instanceof Error ? e.message : "조회 실패");
    } finally {
      setLoading(false);
    }
  }, [procDateFr, procDateTo, procNo, recvNo, itemName, itemNo, serialNo, lotNo, includeCost]);

  useEffect(() => {
    void search(); // 최초 1회 — 기본 90일 범위로 자동조회
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex h-screen flex-col gap-3 bg-zinc-50 p-4">
      <header>
        <h1 className="text-lg font-bold text-zinc-900">서비스처리비용조회</h1>
        <p className="mt-1 text-[12px] text-zinc-500">
          접수/처리 건별 발생 비용 조회 (조회전용). 기본 최근 90일 — 범위를 넓히면 결과가 커질 수 있습니다.
        </p>
      </header>

      <section
        className="flex flex-wrap items-end gap-2 rounded-lg border border-zinc-200 bg-white p-3"
        onKeyDown={(e) => {
          if (e.key === "Enter") void search();
        }}
      >
        <Field label="처리일자(From)">
          <input
            type="date"
            className="rounded border border-zinc-300 px-2 py-1 text-[12px]"
            value={toDateInput(procDateFr)}
            onChange={(e) => setProcDateFr(fromDateInput(e.target.value))}
          />
        </Field>
        <Field label="처리일자(To)">
          <input
            type="date"
            className="rounded border border-zinc-300 px-2 py-1 text-[12px]"
            value={toDateInput(procDateTo)}
            onChange={(e) => setProcDateTo(fromDateInput(e.target.value))}
          />
        </Field>
        <Field label="처리번호">
          <input
            className="w-28 rounded border border-zinc-300 px-2 py-1 text-[12px]"
            value={procNo}
            onChange={(e) => setProcNo(e.target.value)}
            placeholder="처리번호"
          />
        </Field>
        <Field label="접수번호">
          <input
            className="w-28 rounded border border-zinc-300 px-2 py-1 text-[12px]"
            value={recvNo}
            onChange={(e) => setRecvNo(e.target.value)}
            placeholder="접수번호"
          />
        </Field>
        <Field label="품번">
          <input
            className="w-28 rounded border border-zinc-300 px-2 py-1 text-[12px]"
            value={itemNo}
            onChange={(e) => setItemNo(e.target.value)}
            placeholder="품번"
          />
        </Field>
        <Field label="품목명">
          <input
            className="w-28 rounded border border-zinc-300 px-2 py-1 text-[12px]"
            value={itemName}
            onChange={(e) => setItemName(e.target.value)}
            placeholder="품목명"
          />
        </Field>
        <Field label="Serial">
          <input
            className="w-24 rounded border border-zinc-300 px-2 py-1 text-[12px]"
            value={serialNo}
            onChange={(e) => setSerialNo(e.target.value)}
          />
        </Field>
        <Field label="Lot">
          <input
            className="w-24 rounded border border-zinc-300 px-2 py-1 text-[12px]"
            value={lotNo}
            onChange={(e) => setLotNo(e.target.value)}
          />
        </Field>
        <label className="flex items-center gap-1 pb-1 text-[12px] text-zinc-600">
          <input
            type="checkbox"
            checked={includeCost}
            onChange={(e) => setIncludeCost(e.target.checked)}
          />
          재고단가 있는 건만
        </label>
        <button
          type="button"
          onClick={() => void search()}
          disabled={loading}
          className="ml-auto rounded bg-zinc-900 px-4 py-1.5 text-[12px] font-semibold text-white disabled:opacity-50"
        >
          {loading ? "조회중…" : "조회"}
        </button>
      </section>

      {error && (
        <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-700">
          조회 실패 — {error}
        </div>
      )}

      <section className="flex min-h-0 flex-1 flex-col rounded-lg border border-zinc-200 bg-white">
        <div className="flex shrink-0 items-center gap-2 border-b border-zinc-200 px-3 py-2">
          <span className="text-[13px] font-semibold text-zinc-800">조회결과</span>
          <span className="text-[12px] text-zinc-400">{total.toLocaleString()}건</span>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full border-collapse text-[12px]">
            <thead className="sticky top-0 bg-zinc-100">
              <tr>
                {COLUMNS.map((c) => (
                  <th
                    key={String(c.key)}
                    className="whitespace-nowrap border-b border-zinc-200 px-2 py-1.5 text-left font-semibold text-zinc-600"
                  >
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={`${r.ProcSeq}-${i}`} className="hover:bg-zinc-50">
                  {COLUMNS.map((c) => {
                    const v = r[c.key];
                    return (
                      <td
                        key={String(c.key)}
                        className={`whitespace-nowrap border-b border-zinc-100 px-2 py-1 ${c.num ? "text-right" : ""}`}
                      >
                        {c.num ? fmtNum(v as number | null) : ((v as string | null) ?? "")}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {!rows.length && !loading && (
                <tr>
                  <td colSpan={COLUMNS.length} className="px-3 py-8 text-center text-zinc-400">
                    조회된 데이터가 없습니다.
                  </td>
                </tr>
              )}
              {loading && (
                <tr>
                  <td colSpan={COLUMNS.length} className="px-3 py-8 text-center text-zinc-400">
                    불러오는 중…
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-0.5 text-[11px] text-zinc-500">
      {label}
      {children}
    </label>
  );
}
