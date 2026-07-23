"use client";
// app/(protected)/pop/plan-result/Client.tsx
// 상단 조회조건 바(원화면 동일 항목·기본값) + 조회 버튼 + 본조회 그리드(SSNew).
// 하단은 보조조회(GridCanvasC16) 접이식 섹션 — 브리프 E표, 실렌더 여부 Task 7 판정 대기.
import { useCallback, useEffect, useState } from "react";
import { fetchAuxRows, fetchFactUnits, fetchRows, type AuxRow, type FactUnit, type Row } from "./_lib/api";
import RowsGrid, { AUX_ROWS_COLUMNS, ROWS_COLUMNS } from "./_components/RowsGrid";

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** 서버 today() 기준 고정 계산 — 브리프 §H "MAX(SrtDate) 등 데이터 기반 자동추정 로직은 사용 금지" */
function currentMonthRange(): { first: string; last: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const first = new Date(y, m, 1);
  const last = new Date(y, m + 1, 0);
  return {
    first: `${first.getFullYear()}-${pad2(first.getMonth() + 1)}-${pad2(first.getDate())}`,
    last: `${last.getFullYear()}-${pad2(last.getMonth() + 1)}-${pad2(last.getDate())}`,
  };
}

const IF_DATE_OPTIONS = [
  { value: "2000282001", label: "시작일자기준" },
  { value: "2000282002", label: "종료일자기준" },
];

export default function PlanResultClient() {
  const { first, last } = currentMonthRange();

  // 브리프 D표 조회조건
  const [factUnit, setFactUnit] = useState<number>(0);
  const [factUnits, setFactUnits] = useState<FactUnit[]>([]);
  const [templateSeq, setTemplateSeq] = useState<string>("");
  const [srtDate, setSrtDate] = useState<string>(first);
  const [endDate, setEndDate] = useState<string>(last);
  const [procTypeSeq, setProcTypeSeq] = useState<string>("");
  const [prodPlanNo, setProdPlanNo] = useState<string>("");
  const [ifDate, setIfDate] = useState<string>(IF_DATE_OPTIONS[0].value);

  const [rows, setRows] = useState<Row[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 보조조회(GridCanvasC16) — 접이식 하단 섹션 전용 상태
  const [auxOpen, setAuxOpen] = useState(false);
  const [auxRows, setAuxRows] = useState<AuxRow[] | null>(null);
  const [auxLoading, setAuxLoading] = useState(false);
  const [auxError, setAuxError] = useState<string | null>(null);

  useEffect(() => {
    fetchFactUnits()
      .then(setFactUnits)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const onSearch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (prodPlanNo.trim()) params.set("prodPlanNo", prodPlanNo.trim());
      if (factUnit > 0) params.set("factUnit", String(factUnit));
      if (srtDate) params.set("srtDate", srtDate.replaceAll("-", ""));
      if (endDate) params.set("endDate", endDate.replaceAll("-", ""));
      if (templateSeq.trim()) params.set("templateSeq", templateSeq.trim());
      if (procTypeSeq.trim()) params.set("procTypeSeq", procTypeSeq.trim());
      params.set("ifDate", ifDate);
      setRows(await fetchRows(params));
    } catch (e) {
      setRows(null);
      setError(e instanceof Error ? e.message : "조회 실패");
    } finally {
      setLoading(false);
    }
  }, [prodPlanNo, factUnit, srtDate, endDate, templateSeq, procTypeSeq, ifDate]);

  const onAuxSearch = useCallback(async () => {
    setAuxLoading(true);
    setAuxError(null);
    try {
      const params = new URLSearchParams();
      if (prodPlanNo.trim()) params.set("prodPlanNo", prodPlanNo.trim());
      if (factUnit > 0) params.set("factUnit", String(factUnit));
      params.set("srtDate", srtDate.replaceAll("-", ""));
      params.set("endDate", endDate.replaceAll("-", ""));
      setAuxRows(await fetchAuxRows(params));
    } catch (e) {
      setAuxRows(null);
      setAuxError(e instanceof Error ? e.message : "조회 실패");
    } finally {
      setAuxLoading(false);
    }
  }, [prodPlanNo, factUnit, srtDate, endDate]);

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <header className="flex flex-wrap items-end gap-3">
        <h1 className="text-lg font-bold">POP 공정계획결과조회</h1>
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
          공정템플릿
          <input
            type="number"
            className="ml-1 w-24 rounded border px-2 py-1"
            value={templateSeq}
            onChange={(e) => setTemplateSeq(e.target.value)}
            placeholder="전체"
          />
        </label>
        <label className="text-sm">
          작업일
          <input
            type="date"
            className="ml-1 rounded border px-2 py-1"
            value={srtDate}
            onChange={(e) => setSrtDate(e.target.value)}
          />
        </label>
        <label className="text-sm">
          ~
          <input
            type="date"
            className="ml-1 rounded border px-2 py-1"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </label>
        <label className="text-sm">
          공정흐름유형
          <input
            type="number"
            className="ml-1 w-24 rounded border px-2 py-1"
            value={procTypeSeq}
            onChange={(e) => setProcTypeSeq(e.target.value)}
            placeholder="전체"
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
          기준일조건
          <select
            className="ml-1 rounded border px-2 py-1"
            value={ifDate}
            onChange={(e) => setIfDate(e.target.value)}
          >
            {IF_DATE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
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
      {rows && rows.length > 0 && <RowsGrid rows={rows} columns={ROWS_COLUMNS} />}

      {/* 보조조회(GridCanvasC16) — §6b 컬럼정의 부재로 실렌더 여부 미확정. 접이식 섹션으로 격리. */}
      <details
        className="rounded border border-zinc-200 bg-white"
        open={auxOpen}
        onToggle={(e) => setAuxOpen((e.target as HTMLDetailsElement).open)}
      >
        <summary className="cursor-pointer px-3 py-2 text-sm font-semibold text-zinc-600">
          보조 조회 (GridCanvasC16 — 실렌더 여부 미확정)
        </summary>
        <div className="flex flex-col gap-3 border-t border-zinc-200 p-3">
          <div className="flex items-end gap-2">
            <button
              type="button"
              onClick={onAuxSearch}
              disabled={auxLoading}
              className="rounded bg-zinc-700 px-4 py-1.5 text-sm text-white disabled:opacity-50"
            >
              {auxLoading ? "조회 중..." : "보조 조회"}
            </button>
            <span className="text-xs text-zinc-500">
              상단 생산사업장·작업일 조건을 그대로 사용합니다.
            </span>
          </div>
          {auxError && (
            <div className="flex items-center gap-2 rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">
              <span>{auxError}</span>
              <button type="button" onClick={onAuxSearch} className="underline">재시도</button>
            </div>
          )}
          {auxRows && auxRows.length === 0 && !auxError && (
            <div className="rounded border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-500">
              조회 결과 없음
            </div>
          )}
          {auxRows && auxRows.length > 0 && (
            <div className="max-h-96">
              <RowsGrid rows={auxRows} columns={AUX_ROWS_COLUMNS} />
            </div>
          )}
        </div>
      </details>
    </div>
  );
}
