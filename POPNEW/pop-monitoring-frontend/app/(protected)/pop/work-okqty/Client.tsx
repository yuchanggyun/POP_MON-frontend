"use client";
// app/(protected)/pop/work-okqty/Client.tsx
// POP공수(양품수량) 조회_EVDM (PgmSeq 2003743) 웹 재현 — 조회 전용.
// 원화면은 조회+OKQty 입력+생산실적저장 겸용이나 웹 범위는 조회만(브리프 §H.3).
import { useCallback, useEffect, useState } from "react";
import { fetchFactUnits, fetchRows, type FactUnitRow, type Row } from "./_lib/api";
import RowsGrid from "./_components/RowsGrid";

/** 브리프 D표: 화면 미확인이라 웹 기본값은 당월(YYYYMM) 제안 */
function currentYearMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export default function WorkOkqtyClient() {
  const [factUnits, setFactUnits] = useState<FactUnitRow[]>([]);
  const [factUnit, setFactUnit] = useState<number | "">("");
  const [workingDate, setWorkingDate] = useState<string>(currentYearMonth()); // YYYYMM
  const [workOrderNo, setWorkOrderNo] = useState<string>("");
  const [prodPlanNo, setProdPlanNo] = useState<string>("");

  const [rows, setRows] = useState<Row[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 생산사업장 콤보 로드 (proc-type-work/fact-units 로직 복제)
  // DTO·SP는 FactUnit=0을 "전체"로 지원(BE 무변경) — 기본 선택도 전체로 맞춘다.
  useEffect(() => {
    let cancelled = false;
    fetchFactUnits()
      .then((list) => {
        if (cancelled) return;
        setFactUnits(list);
        setFactUnit(0);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(`생산사업장 조회 실패: ${e instanceof Error ? e.message : String(e)}`);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const onSearch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (factUnit !== "") params.set("factUnit", String(factUnit));
      if (workingDate.trim() !== "") params.set("workingDate", workingDate.trim());
      if (workOrderNo.trim() !== "") params.set("workOrderNo", workOrderNo.trim());
      if (prodPlanNo.trim() !== "") params.set("prodPlanNo", prodPlanNo.trim());
      setRows(await fetchRows(params));
    } catch (e) {
      setRows(null);
      setError(e instanceof Error ? e.message : "조회 실패");
    } finally {
      setLoading(false);
    }
  }, [factUnit, workingDate, workOrderNo, prodPlanNo]);

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <header className="flex flex-wrap items-end gap-3">
        <h1 className="text-lg font-bold">POP공수(양품수량) 조회</h1>
        <label className="text-sm">
          생산사업장
          <select
            className="ml-1 rounded border px-2 py-1"
            value={factUnit}
            onChange={(e) => setFactUnit(e.target.value === "" ? "" : Number(e.target.value))}
          >
            <option value={0}>전체</option>
            {factUnits.map((f) => (
              <option key={f.factUnit} value={f.factUnit}>
                {f.factUnitName}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          작업일자(월)
          <input
            type="month"
            className="ml-1 rounded border px-2 py-1"
            value={`${workingDate.slice(0, 4)}-${workingDate.slice(4, 6)}`}
            onChange={(e) => setWorkingDate(e.target.value.replaceAll("-", ""))}
          />
        </label>
        <label className="text-sm">
          생산계획번호
          <input
            type="text"
            className="ml-1 rounded border px-2 py-1"
            value={prodPlanNo}
            onChange={(e) => setProdPlanNo(e.target.value)}
          />
        </label>
        <label className="text-sm">
          작업지시번호
          <input
            type="text"
            className="ml-1 rounded border px-2 py-1"
            value={workOrderNo}
            onChange={(e) => setWorkOrderNo(e.target.value)}
          />
        </label>
        <button
          type="button"
          onClick={onSearch}
          disabled={loading}
          className="rounded bg-zinc-800 px-4 py-1.5 text-sm text-white disabled:opacity-50"
        >
          {loading ? "조회 중..." : "조회"}
        </button>
      </header>
      {error && (
        <div className="flex items-center gap-2 rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">
          <span>{error}</span>
          <button type="button" onClick={onSearch} className="underline">재시도</button>
        </div>
      )}
      {rows && rows.length === 0 && !error && (
        <div className="rounded border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-500">
          조회 결과 없음
        </div>
      )}
      {rows && rows.length > 0 && <RowsGrid rows={rows} />}
    </div>
  );
}
