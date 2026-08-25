"use client";
// app/(protected)/pop/daily-work-list/Client.tsx
// POP 공정일정조회_evdm (PgmSeq 2003614) 웹 재현 — 조회 전용.
// Tab1(공정일정조회)/Tab2(공정작업단계조회)는 독립 조회(브리프 E — 파라미터 체인 없음).
// 조회조건은 브리프 D표 실효 필터 4개만 노출: FactUnit(필수)/SpecSeq/ModelSeq/SerialNo.
// (근거: .tmp/pop-web-batch1/briefs/pop-web-batch1-daily-work-list-brief.md)

import { useCallback, useEffect, useState } from "react";
import {
  fetchFactUnits,
  fetchTab1,
  fetchTab2,
  type FactUnitRow,
  type PivotResult,
} from "./_lib/api";
import PivotGrid from "./_components/PivotGrid";

type TabKey = "tab1" | "tab2";

export default function DailyWorkListClient() {
  const [factUnits, setFactUnits] = useState<FactUnitRow[]>([]);
  const [factUnit, setFactUnit] = useState<number>(0);
  const [specSeq, setSpecSeq] = useState<string>("");
  const [modelSeq, setModelSeq] = useState<string>("");
  const [serialNo, setSerialNo] = useState<string>("");

  const [tab, setTab] = useState<TabKey>("tab1");
  const [data, setData] = useState<PivotResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [queried, setQueried] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [factUnitsError, setFactUnitsError] = useState<string | null>(null);

  // 생산사업장 콤보 로드 (실패는 메인 error와 분리된 자체 배너+자체 재시도 — std-worktime/Client.tsx 패턴)
  const loadFactUnits = useCallback(() => {
    let cancelled = false;
    setFactUnitsError(null);
    fetchFactUnits()
      .then((rows) => {
        if (cancelled) return;
        setFactUnits(rows);
        if (rows[0]) setFactUnit(rows[0].factUnit);
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setFactUnitsError(e instanceof Error ? e.message : String(e));
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const cancel = loadFactUnits();
    return cancel;
  }, [loadFactUnits]);

  // 탭 전환 시 이전 결과 초기화 (Tab1/Tab2 독립 조회 — 브리프 E)
  const onChangeTab = useCallback((next: TabKey) => {
    setTab(next);
    setData(null);
    setQueried(false);
    setError(null);
  }, []);

  const onQuery = useCallback(() => {
    if (factUnit <= 0) {
      setError("생산사업장을 선택하세요.");
      return;
    }
    setLoading(true);
    setError(null);
    const filters = {
      factUnit,
      specSeq: specSeq.trim() === "" ? undefined : Number(specSeq),
      modelSeq: modelSeq.trim() === "" ? undefined : Number(modelSeq),
      serialNo: serialNo.trim() === "" ? undefined : serialNo.trim(),
    };
    const request = tab === "tab1" ? fetchTab1(filters) : fetchTab2(filters);
    request
      .then((result) => {
        setData(result);
        setQueried(true);
      })
      .catch((e: unknown) => {
        setData(null);
        setError(e instanceof Error ? e.message : "조회 실패");
      })
      .finally(() => setLoading(false));
  }, [tab, factUnit, specSeq, modelSeq, serialNo]);

  return (
    <div className="flex h-screen flex-col bg-[#f4f6fa] p-4">
      <div className="mx-auto flex h-full w-full max-w-[1600px] min-w-0 flex-col gap-3">
        <div className="flex shrink-0 items-center gap-3">
          <h1 className="text-[17px] font-extrabold text-[#26324a]">POP 공정일정조회</h1>
          <span className="text-[11.5px] font-bold text-[#98a3b3]">
            {loading ? "조회중…" : "조회 전용"}
          </span>
        </div>

        {/* 탭 — Tab1/Tab2 독립 조회 */}
        <div className="flex shrink-0 gap-1 rounded-lg bg-[#eef1f5] p-1 text-[12.5px] font-bold">
          <button
            type="button"
            onClick={() => onChangeTab("tab1")}
            className={`rounded-md px-3 py-1.5 ${
              tab === "tab1" ? "bg-white text-[#26324a] shadow" : "text-[#8a93a3]"
            }`}
          >
            공정일정조회
          </button>
          <button
            type="button"
            onClick={() => onChangeTab("tab2")}
            className={`rounded-md px-3 py-1.5 ${
              tab === "tab2" ? "bg-white text-[#26324a] shadow" : "text-[#8a93a3]"
            }`}
          >
            공정작업단계조회
          </button>
        </div>

        {/* 조회조건 카드 — 브리프 D표: 실효 필터 4개만(날짜류는 SP dead code라 UI 미생성) */}
        <section className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-[#dfe3ea] bg-white px-3.5 py-2.5">
          <label className="text-[11.5px] font-bold text-[#5b6470]">생산사업장</label>
          <select
            value={factUnit}
            onChange={(e) => setFactUnit(Number(e.target.value))}
            className="rounded border border-[#c9d0da] px-2 py-1 text-[12.5px]"
          >
            <option value={0}>선택</option>
            {factUnits.map((f) => (
              <option key={f.factUnit} value={f.factUnit}>
                {f.factUnitName}
              </option>
            ))}
          </select>

          <label className="text-[11.5px] font-bold text-[#5b6470]">사양구조</label>
          <input
            type="number"
            value={specSeq}
            onChange={(e) => setSpecSeq(e.target.value)}
            placeholder="전체"
            className="w-24 rounded border border-[#c9d0da] px-2 py-1 text-[12.5px]"
          />

          <label className="text-[11.5px] font-bold text-[#5b6470]">
            기종{tab === "tab2" ? " *" : ""}
          </label>
          <input
            type="number"
            value={modelSeq}
            onChange={(e) => setModelSeq(e.target.value)}
            placeholder="전체"
            className="w-28 rounded border border-[#c9d0da] px-2 py-1 text-[12.5px]"
          />

          <label className="text-[11.5px] font-bold text-[#5b6470]">
            호기{tab === "tab2" ? " *" : ""}
          </label>
          <input
            type="text"
            value={serialNo}
            onChange={(e) => setSerialNo(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onQuery();
            }}
            placeholder="전체"
            className="w-28 rounded border border-[#c9d0da] px-2 py-1 text-[12.5px]"
          />

          {tab === "tab2" ? (
            <span className="text-[11px] text-[#98a3b3]">
              * 기종 또는 호기 중 1개 이상 필수 (전체조회 시 20만행 이상 — 브리프 성능 경고)
            </span>
          ) : null}

          <button
            type="button"
            onClick={onQuery}
            disabled={loading}
            className="ml-auto rounded bg-[#26324a] px-4 py-1.5 text-[12.5px] font-bold text-white disabled:opacity-50"
          >
            {loading ? "조회 중…" : "조회"}
          </button>
        </section>

        {factUnitsError ? (
          <div className="flex shrink-0 items-center gap-2 rounded-lg border border-[#f3d9a0] bg-[#fdf3e0] px-3 py-2 text-[12px] font-bold text-[#a3690f]">
            <span>생산사업장 조회 실패: {factUnitsError}</span>
            <button type="button" onClick={loadFactUnits} className="underline">
              재시도
            </button>
          </div>
        ) : null}

        {error ? (
          <div className="flex shrink-0 items-center gap-2 rounded-lg border border-[#f3c1c1] bg-[#fdeaea] px-3 py-2 text-[12px] font-bold text-[#c22525]">
            <span>{error}</span>
            <button type="button" onClick={onQuery} className="underline">
              재시도
            </button>
          </div>
        ) : null}

        <div className="min-h-0 flex-1 overflow-hidden rounded-lg border border-[#dfe3ea] bg-white">
          <PivotGrid
            columns={data?.columns ?? []}
            rows={data?.rows ?? []}
            loading={loading}
            queried={queried}
            multiline={tab === "tab2"}
            showProdPlanSeq={tab === "tab1"}
          />
        </div>
      </div>
    </div>
  );
}
