// app/(protected)/monit/dr/daily/grid/waiting/Client.tsx
"use client";

import { useMemo, useState } from "react";
import { useMonitGridQuery } from "../../../../_shared/_hooks/useMonitGridQuery";
import { calculateStatsForKeys, formatTime } from "../../../../_shared/_lib/utils";
import TopBar from "../../../../_shared/_components/TopBar";
import MonitoringGridLayout from "../../../../_shared/_components/monitoring/MonitoringGridLayout";
import {
  DR_GRID_COLS,
  DR_GRID_ROWS,
  DR_GRID_SPLIT,
  DR_LAYOUT_CONFIG,
  DR_LAYOUT_PROCESS_KEYS,
} from "../../../_config/drLayout";
import { DR_FACT_UNIT, DR_SUBTITLE } from "../../../_lib/constants";

const getTodayString = (): string => {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export default function DailyGridWaitingClient() {
  const [selectedDate, setSelectedDate] = useState<string>(getTodayString());

  const { rows, loading, status, error, lastUpdated, refetch } = useMonitGridQuery({
    factUnit: DR_FACT_UNIT,
    source: "monitoring",
    window: "daily",
    date: selectedDate,
    endpoint: "processes-waiting",
  });

  const stats = useMemo(
    () => calculateStatsForKeys(rows, DR_LAYOUT_PROCESS_KEYS),
    [rows],
  );
  const lastText = formatTime(lastUpdated);

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,#dbeafe_0%,#f8fafc_38%,#eef2f7_100%)] text-slate-900 flex flex-col">
      <TopBar
        stats={stats}
        status={status}
        lastUpdated={lastText}
        error={error}
        onRefresh={refetch}
        title="공정별 작업대기 모니터링"
        subtitle={DR_SUBTITLE}
        selectedDate={selectedDate}
        onDateChange={setSelectedDate}
        showStatusLegend
        showCompletedLegend
        hideStats
        hideInProgressLegend
        hideErrorLegend
      />
      <MonitoringGridLayout
        rows={rows}
        loading={loading}
        layout={DR_LAYOUT_CONFIG}
        leftGridCols={DR_GRID_COLS}
        leftGridRows={DR_GRID_ROWS}
        gridSplit={DR_GRID_SPLIT}
        rowMinHeight={120}
        headerTint="#e2e8f0"
        headerAccent="#94a3b8"
        filterStatuses={["waiting", "wip", "completed"]}
        cellVariant="waiting"
      />
    </div>
  );
}
