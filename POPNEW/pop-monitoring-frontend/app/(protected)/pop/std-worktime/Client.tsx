"use client";
// app/(protected)/pop/std-worktime/Client.tsx
// 조회조건 바(브리프 D표: 생산사업장 필수 콤보 + 기종/호기 선택) + 조회 버튼 + 그리드.
// WorkingENDDate(지정년월)/SpecSeq(사양구조)/fltProdPlanSeq는 브리프 H.1(b)(c) dead
// parameter로 확정돼 UI에 두지 않는다(게이트 결정, BINDING).
import { useCallback, useEffect, useState } from "react";
import { fetchFactUnits, fetchRows, type FactUnit, type Row } from "./_lib/api";
import RowsGrid from "./_components/RowsGrid";

export default function StdWorktimeClient() {
  const [factUnits, setFactUnits] = useState<FactUnit[]>([]);
  const [factUnitsError, setFactUnitsError] = useState<string | null>(null);
  const [factUnit, setFactUnit] = useState<string>("");
  const [modelSeq, setModelSeq] = useState<string>("");
  const [serialNo, setSerialNo] = useState<string>("");

  const [rows, setRows] = useState<Row[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchFactUnits()
      .then((list) => {
        if (!cancelled) setFactUnits(list);
      })
      .catch((e) => {
        if (!cancelled) {
          setFactUnitsError(e instanceof Error ? e.message : "생산사업장 목록 조회 실패");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const onSearch = useCallback(async () => {
    if (!factUnit) {
      setError("생산사업장을 선택하세요.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("factUnit", factUnit);
      if (modelSeq) params.set("modelSeq", modelSeq);
      if (serialNo) params.set("serialNo", serialNo);
      setRows(await fetchRows(params));
    } catch (e) {
      setRows(null);
      setError(e instanceof Error ? e.message : "조회 실패");
    } finally {
      setLoading(false);
    }
  }, [factUnit, modelSeq, serialNo]);

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <header className="flex flex-wrap items-end gap-3">
        <h1 className="text-lg font-bold">POP 기종호기별 작업공수</h1>
        <label className="text-sm">
          생산사업장
          <select
            className="ml-1 rounded border px-2 py-1"
            value={factUnit}
            onChange={(e) => setFactUnit(e.target.value)}
          >
            <option value="">선택</option>
            {factUnits.map((f) => (
              <option key={f.factUnit} value={f.factUnit}>
                {f.factUnitName}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          기종(ModelSeq)
          <input
            type="text"
            inputMode="numeric"
            className="ml-1 w-28 rounded border px-2 py-1"
            value={modelSeq}
            onChange={(e) => setModelSeq(e.target.value.replace(/\D/g, ""))}
            placeholder="전체"
          />
        </label>
        <label className="text-sm">
          호기
          <input
            type="text"
            className="ml-1 w-32 rounded border px-2 py-1"
            value={serialNo}
            onChange={(e) => setSerialNo(e.target.value)}
            placeholder="전체"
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
      {factUnitsError && (
        <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-700">
          생산사업장 목록 조회 실패: {factUnitsError}
        </div>
      )}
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
