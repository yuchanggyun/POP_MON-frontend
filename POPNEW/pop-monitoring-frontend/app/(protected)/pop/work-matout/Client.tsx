"use client";
// app/(protected)/pop/work-matout/Client.tsx
// POP자재출고 작업지시 공수 조회_EVDM (PgmSeq 2003742) 웹 재현 — 조회 전용.
// 조회조건: 브리프 D표 (생산사업장/작업일자(월)/생산계획번호/작업지시번호).
import { useCallback, useEffect, useState } from "react";
import { fetchFactUnits, fetchRows, type FactUnitRow, type Row } from "./_lib/api";
import RowsGrid, { FLAG_TITLES } from "./_components/RowsGrid";

/** 브리프 D표: WorkingDate 생략 시 SP 자재출고 분기 사실상 0건 — 웹 기본값 당월 */
function currentYearMonthInput(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export default function WorkMatoutClient() {
  const [factUnits, setFactUnits] = useState<FactUnitRow[]>([]);
  const [factUnit, setFactUnit] = useState<number>(0);
  const [yearMonth, setYearMonth] = useState<string>(currentYearMonthInput()); // 'YYYY-MM'
  const [workOrderNo, setWorkOrderNo] = useState<string>("");
  const [prodPlanNo, setProdPlanNo] = useState<string>("");

  const [rows, setRows] = useState<Row[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 생산사업장 콤보 로드 (브리프 D표 — 코드헬프 60001 복제, 기본값 전체)
  useEffect(() => {
    let cancelled = false;
    fetchFactUnits()
      .then((r) => {
        if (!cancelled) setFactUnits(r);
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setError(`생산사업장 조회 실패: ${e instanceof Error ? e.message : String(e)}`);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const onSearch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(
        await fetchRows({
          factUnit: factUnit || undefined,
          workingDate: yearMonth.replace("-", ""),
          workOrderNo: workOrderNo || undefined,
          prodPlanNo: prodPlanNo || undefined,
        }),
      );
    } catch (e) {
      setRows(null);
      setError(e instanceof Error ? e.message : "조회 실패");
    } finally {
      setLoading(false);
    }
  }, [factUnit, yearMonth, workOrderNo, prodPlanNo]);

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <header className="flex flex-wrap items-end gap-3">
        <h1 className="text-lg font-bold">POP자재출고 작업지시 공수</h1>
        <span className="text-xs font-semibold text-zinc-400">조회 전용</span>
      </header>

      <section className="flex flex-wrap items-end gap-3 rounded border border-zinc-200 bg-white px-3 py-2.5">
        <label className="text-sm">
          생산사업장
          <select
            className="ml-1 rounded border px-2 py-1"
            value={factUnit}
            onChange={(e) => setFactUnit(Number(e.target.value))}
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
            value={yearMonth}
            onChange={(e) => setYearMonth(e.target.value)}
          />
        </label>
        <label className="text-sm">
          생산계획번호
          <input
            type="text"
            className="ml-1 rounded border px-2 py-1"
            value={prodPlanNo}
            placeholder="부분일치"
            onChange={(e) => setProdPlanNo(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onSearch();
            }}
          />
        </label>
        <label className="text-sm">
          작업지시번호
          <input
            type="text"
            className="ml-1 rounded border px-2 py-1"
            value={workOrderNo}
            placeholder="부분일치"
            onChange={(e) => setWorkOrderNo(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onSearch();
            }}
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
      </section>

      <div className="flex flex-wrap items-center gap-2.5 text-xs text-zinc-500">
        <span>구분(Flag):</span>
        {Object.entries(FLAG_TITLES).map(([code, title]) => (
          <span key={code} title={title} className="rounded bg-zinc-100 px-1.5 py-0.5">
            {code}
          </span>
        ))}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">
          <span>{error}</span>
          <button type="button" onClick={onSearch} className="underline">
            재시도
          </button>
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
