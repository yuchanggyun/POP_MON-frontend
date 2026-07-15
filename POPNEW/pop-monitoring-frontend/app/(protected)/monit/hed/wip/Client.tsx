// app/(protected)/monit/hed/wip/Client.tsx — 공정별 재공품 현황 (HED 화면32)
"use client";

import { useMemo, useState } from "react";
import { useWipQuery } from "./_hooks/useWipQuery";
import type { BuKey } from "./_lib/types";
import FilterBar, { GroupFilter } from "./_components/FilterBar";
import ProcColumn from "./_components/ProcColumn";

const stripBuPrefix = (name: string): string => name.replace(/^(FE|CP|AT)_/, "");

export default function WipClient() {
  const [bu, setBu] = useState<BuKey>("fe");
  const [group, setGroup] = useState<GroupFilter>("all");
  const [showFossil, setShowFossil] = useState(false);

  const { data, loading, error, refetch } = useWipQuery(bu);

  const hasJegwan = useMemo(
    () => (data?.locations ?? []).some((l) => l.group === "jegwan"),
    [data],
  );

  // 현재 그룹 필터 반영 위치들 (화석 토글 전) — 카운트·가시성 계산의 공통 기준
  const groupLocations = useMemo(
    () =>
      (data?.locations ?? []).filter((l) => group === "all" || l.group === group),
    [data, group],
  );

  // 화석 토글 라벨 수치 = 현재 그룹 내 화석 카드 수 (전역 summary 아님)
  const groupFossilCount = useMemo(
    () =>
      groupLocations.reduce(
        (sum, l) => sum + l.units.filter((u) => u.fossil).length,
        0,
      ),
    [groupLocations],
  );

  const visible = useMemo(
    () =>
      groupLocations.map((l) => {
        // 화석은 컬럼 말미 배치 (스펙 §4 — live 먼저, 각 그룹 내 staleDays DESC 유지)
        const live = l.units.filter((u) => !u.fossil);
        const fossils = showFossil ? l.units.filter((u) => u.fossil) : [];
        return { ...l, units: [...live, ...fossils] };
      }),
    [groupLocations, showFossil],
  );

  const totalVisibleUnits = useMemo(
    () => visible.reduce((sum, l) => sum + l.units.length, 0),
    [visible],
  );

  const changeBu = (next: BuKey) => {
    setGroup("all");
    setBu(next);
  };

  return (
    <div className="min-h-screen bg-[#0d1a2e] px-6 py-6 text-slate-100">
      <div className="mx-auto flex max-w-[1900px] flex-col gap-5">
        <header className="flex items-center justify-between">
          <h1 className="text-xl font-bold">❖ 공정별 재공품 현황</h1>
          {data && (
            <span className="text-xs text-slate-400">
              재공 {data.summary.liveUnits}
              {bu === "at" ? "로트" : "대"} · 갱신{" "}
              {new Date(data.generatedAt).toLocaleTimeString("ko-KR")}
              {data.summary.unmappedUnits > 0 && ` · 위치미상 ${data.summary.unmappedUnits}`}
            </span>
          )}
        </header>
        <FilterBar
          bu={bu}
          group={group}
          hasJegwan={hasJegwan}
          showFossil={showFossil}
          fossilCount={groupFossilCount}
          loading={loading}
          onBu={changeBu}
          onGroup={setGroup}
          onFossil={setShowFossil}
          onRefresh={() => void refetch()}
        />
        {error && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
            {error}
          </div>
        )}
        {data && !loading && totalVisibleUnits === 0 ? (
          <div className="rounded-lg border border-slate-600/40 bg-slate-800/40 px-4 py-8 text-center text-sm text-slate-400">
            표시할 재공품이 없습니다
            {!showFossil && groupFossilCount > 0
              ? ` (60일+ 무활동 ${groupFossilCount}건은 토글로 표시)`
              : ""}
            .
          </div>
        ) : (
          <div className="overflow-x-auto pb-4">
            <div className="flex gap-3">
              {visible.map((l) => (
                <ProcColumn
                  key={l.procLocSeq}
                  name={stripBuPrefix(l.procLocName)}
                  units={l.units}
                  unitLabel={bu === "at" ? "로트" : "대"}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
