// app/(protected)/monit/hed/workers/_components/WorkTab.tsx — 탭1 인원별 작업 현황 (기존 로직 추출)
"use client";

import { useMemo, useState } from "react";
import { useWorkerStatusQuery } from "../_hooks/useWorkerStatusQuery";
import type { WorkerStatusParams } from "../_lib/api";
import type { BuKey } from "../_lib/types";
import FilterBar from "./FilterBar";
import SummaryCards from "./SummaryCards";
import WorkerGrid from "./WorkerGrid";
import ProcTypeHoursPanel from "./ProcTypeHoursPanel";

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

export default function WorkTab() {
  // 기본 기간: 오늘 포함 최근 7일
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
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-end">
        {data && (
          <span className="text-xs text-ink-muted">
            {data.from} ~ {data.to} · {data.rowCount}건
          </span>
        )}
      </div>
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
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}
      {data?.truncated && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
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
  );
}
