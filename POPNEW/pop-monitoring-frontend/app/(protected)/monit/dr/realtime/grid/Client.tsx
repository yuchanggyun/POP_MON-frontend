// app/(protected)/monit/dr/realtime/grid/Client.tsx
"use client";

import { useMemo } from "react";
import { useMonitGridQuery } from "../../../_shared/_hooks/useMonitGridQuery";
import { calculateStatsForKeys, formatTime } from "../../../_shared/_lib/utils";
import TopBar from "../../../_shared/_components/TopBar";
import MonitoringGridLayout from "../../../_shared/_components/monitoring/MonitoringGridLayout";
import {
  DR_GRID_COLS,
  DR_GRID_ROWS,
  DR_GRID_SPLIT,
  DR_LAYOUT_CONFIG,
  DR_LAYOUT_PROCESS_KEYS,
} from "../../_config/drLayout";
import { DR_FACT_UNIT, DR_SUBTITLE } from "../../_lib/constants";

export default function RealtimeGridClient() {
  const { rows, loading, status, error, lastUpdated, refetch } = useMonitGridQuery({
    factUnit: DR_FACT_UNIT,
    source: "monitoring",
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
        title="실시간 공정 모니터링"
        subtitle={DR_SUBTITLE}
      />
      <MonitoringGridLayout
        rows={rows}
        loading={loading}
        layout={DR_LAYOUT_CONFIG}
        leftGridCols={DR_GRID_COLS}
        leftGridRows={DR_GRID_ROWS}
        gridSplit={DR_GRID_SPLIT}
      />
    </div>
  );
}
