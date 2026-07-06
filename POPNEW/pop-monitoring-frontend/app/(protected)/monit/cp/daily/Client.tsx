// app/(protected)/monit/cp/daily/Client.tsx
"use client";

import { useMemo } from "react";
import { useCpGridQuery } from "../_hooks/useCpGridQuery";
import { calculateStats, formatTime } from "../_lib/utils";
import TopBar from "../_components/TopBar";
import GridTable from "./_components/GridTable";

export default function DailyClient() {
  const { rows, loading, status, error, lastUpdated, refetch } = useCpGridQuery({
    source: "monitoring",
    window: "daily",
    shape: "daily-grid",
  });

  const stats = useMemo(() => calculateStats(rows), [rows]);
  const lastText = formatTime(lastUpdated);

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,#dbeafe_0%,#f8fafc_38%,#eef2f7_100%)] text-slate-900 flex flex-col">
      <TopBar
        stats={stats}
        status={status}
        lastUpdated={lastText}
        error={error}
        onRefresh={refetch}
      />
      <GridTable rows={rows} loading={loading} />
    </div>
  );
}
