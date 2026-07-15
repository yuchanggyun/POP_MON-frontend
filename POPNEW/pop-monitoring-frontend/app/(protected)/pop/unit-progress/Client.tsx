"use client";
// app/(protected)/pop/unit-progress/Client.tsx
// 호기별 작업 진도 — 좌측 호기 리스트 + 우측 요약/로케이션 공정카드/작업 상세.
// 스펙: docs/superpowers/specs/2026-07-13-pop-unit-progress-web-design.md §5

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  fetchDetail,
  fetchFilters,
  fetchUnits,
  type Filters,
  type UnitDetail,
  type UnitItem,
} from "./_lib/api";
import { monthToYyyymm } from "./_lib/ui";
import FilterBar from "./_components/FilterBar";
import UnitList from "./_components/UnitList";
import SummaryCards from "./_components/SummaryCards";
import LocationSection from "./_components/LocationSection";
import WorkDetailTable from "./_components/WorkDetailTable";

const currentMonthInput = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

export default function UnitProgressClient() {
  const apiBase = useSearchParams().get("apiBase");
  const [filters, setFilters] = useState<Filters>({ factUnits: [], models: [] });
  const [factUnit, setFactUnit] = useState(0);
  const [modelSeq, setModelSeq] = useState(0);
  const [serialNo, setSerialNo] = useState("");
  const [monthFrom, setMonthFrom] = useState(currentMonthInput());
  const [monthTo, setMonthTo] = useState(currentMonthInput());
  const [units, setUnits] = useState<UnitItem[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [detail, setDetail] = useState<UnitDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchFilters(0, apiBase)
      .then((f) => {
        setFilters(f);
        if (f.factUnits.length > 0) setFactUnit(f.factUnits[0].factUnit);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [apiBase]);

  const search = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSelected(null);
    setDetail(null);
    try {
      const rows = await fetchUnits(
        {
          factUnit,
          monthFrom: monthToYyyymm(monthFrom),
          monthTo: monthToYyyymm(monthTo),
          modelSeq,
          serialNo: serialNo.trim(),
        },
        apiBase,
      );
      setUnits(rows);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
      setUnits([]);
    } finally {
      setLoading(false);
    }
  }, [apiBase, factUnit, monthFrom, monthTo, modelSeq, serialNo]);

  // 사업부 결정 후 최초 1회 자동 조회
  useEffect(() => {
    if (factUnit > 0) void search();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [factUnit]);

  // 사업부 변경 시 기종 콤보 재조회 (스펙 §4 — 사업부 필터 반영)
  useEffect(() => {
    if (factUnit <= 0) return;
    setModelSeq(0);
    fetchFilters(factUnit, apiBase)
      .then((f) => setFilters((prev) => ({ ...prev, models: f.models })))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [factUnit, apiBase]);

  const select = useCallback(
    async (prodPlanSeq: number) => {
      setSelected(prodPlanSeq);
      setDetailLoading(true);
      setError(null);
      try {
        setDetail(await fetchDetail(prodPlanSeq, apiBase));
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : String(e));
        setDetail(null);
      } finally {
        setDetailLoading(false);
      }
    },
    [apiBase],
  );

  return (
    <div className="min-h-screen bg-[#f4f6fa] p-4">
      <div className="mx-auto max-w-[1500px] space-y-3">
        <h1 className="text-[17px] font-extrabold text-[#26324a]">
          호기별 작업 진도 현황
        </h1>
        <FilterBar
          filters={filters}
          factUnit={factUnit}
          modelSeq={modelSeq}
          serialNo={serialNo}
          monthFrom={monthFrom}
          monthTo={monthTo}
          loading={loading}
          onFactUnit={setFactUnit}
          onModelSeq={setModelSeq}
          onSerialNo={setSerialNo}
          onMonthFrom={setMonthFrom}
          onMonthTo={setMonthTo}
          onSearch={() => void search()}
        />
        {error && (
          <div className="rounded-lg border border-[#f3c1c1] bg-[#fdeaea] px-3 py-2 text-[12px] font-bold text-[#c22525]">
            {error}
          </div>
        )}
        <div className="flex gap-3">
          <UnitList units={units} selected={selected} loading={loading} onSelect={(s) => void select(s)} />
          <div className="min-w-0 flex-1 space-y-3">
            {detailLoading && (
              <div className="rounded-xl border border-[#e9edf3] bg-white p-8 text-center text-[12px] text-[#98a3b3]">
                상세 조회 중…
              </div>
            )}
            {!detailLoading && detail && (
              <>
                <SummaryCards summary={detail.summary} />
                {detail.locations.map((loc) => (
                  <LocationSection key={loc.procLocSeq} location={loc} />
                ))}
                <WorkDetailTable rows={detail.workDetails} />
              </>
            )}
            {!detailLoading && !detail && (
              <div className="rounded-xl border border-dashed border-[#d5dce6] bg-white p-10 text-center text-[12.5px] text-[#98a3b3]">
                좌측 호기 리스트에서 호기를 선택하세요.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
