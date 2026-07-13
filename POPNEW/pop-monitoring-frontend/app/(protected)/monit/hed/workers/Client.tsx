// app/(protected)/monit/hed/workers/Client.tsx — 인원별 생산현황 조회 (HED 화면36)
"use client";

import { useMemo, useState } from "react";
import { useWorkerStatusQuery } from "./_hooks/useWorkerStatusQuery";
import type { WorkerStatusParams } from "./_lib/api";
import type { BuKey } from "./_lib/types";
import FilterBar from "./_components/FilterBar";
import SummaryCards from "./_components/SummaryCards";
import WorkerGrid from "./_components/WorkerGrid";
import ProcTypeHoursPanel from "./_components/ProcTypeHoursPanel";

const ymd = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}${m}${day}`;
};
const daysAgo = (n: number): Date => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
};

export default function WorkerStatusClient() {
  // 기본 기간: 오늘 포함 최근 7일 (설계 §6)
  const [bu, setBu] = useState<BuKey>("fe");
  const [from, setFrom] = useState<string>(() => ymd(daysAgo(6)));
  const [to, setTo] = useState<string>(() => ymd(new Date()));
  const [params, setParams] = useState<WorkerStatusParams | null>(() => ({
    bu: "fe",
    from: ymd(daysAgo(6)),
    to: ymd(new Date()),
  }));
  const [empFilter, setEmpFilter] = useState<string>("");

  const { data, loading, error } = useWorkerStatusQuery(params);

  const empNames = useMemo(() => {
    const set = new Set((data?.rows ?? []).map((r) => r.empName));
    return Array.from(set).sort((a, b) => a.localeCompare(b, "ko"));
  }, [data]);

  const filteredRows = useMemo(
    () => (data?.rows ?? []).filter((r) => !empFilter || r.empName === empFilter),
    [data, empFilter],
  );

  const search = () => {
    setEmpFilter("");
    setParams({ bu, from, to });
  };

  return (
    <div className="min-h-screen bg-[#0d1a2e] px-6 py-6 text-slate-100">
      <div className="mx-auto flex max-w-[1800px] flex-col gap-5">
        <header className="flex items-center justify-between">
          <h1 className="text-xl font-bold">인원별 생산현황 조회</h1>
          {data && (
            <span className="text-xs text-slate-400">
              {data.from} ~ {data.to} · {data.rowCount}건
            </span>
          )}
        </header>
        <FilterBar
          bu={bu}
          from={from}
          to={to}
          loading={loading}
          onBu={setBu}
          onFrom={setFrom}
          onTo={setTo}
          onSearch={search}
        />
        {error && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
            {error}
          </div>
        )}
        {data?.truncated && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
            표시 상한({data.rowCount}건)을 초과했습니다. 기간을 좁혀 다시 조회하세요.
          </div>
        )}
        {data && <SummaryCards summary={data.summary} />}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_380px]">
          <WorkerGrid
            rows={filteredRows}
            empNames={empNames}
            empFilter={empFilter}
            onEmpFilter={setEmpFilter}
            loading={loading}
          />
          <ProcTypeHoursPanel byProcType={data?.byProcType ?? []} />
        </div>
      </div>
    </div>
  );
}
