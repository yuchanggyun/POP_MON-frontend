// app/(protected)/monit/dr/daily/grid/status/Client.tsx
//
// CP 상태화면은 우측 검사 존 때문에 전용 DailyMonitoringGridLayout(7행 고정)을 쓰지만,
// DR 은 우측 존이 없어 공유 MonitoringGridLayout + leftGridRows=1 로 충분하다.
"use client";

import { useMemo, useState } from "react";
import type { ProcData } from "../../../../_shared/_lib/types";
import { useMonitGridQuery } from "../../../../_shared/_hooks/useMonitGridQuery";
import { calculateStatsForKeys, formatTime } from "../../../../_shared/_lib/utils";
import TopBar from "../../../../_shared/_components/TopBar";
import MonitoringGridLayout from "../../../../_shared/_components/monitoring/MonitoringGridLayout";
import UnitDetailModal from "../../../../_shared/_components/UnitDetailModal";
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

type SelectedCell = { cell: ProcData; accent: string };

export default function DailyGridStatusClient() {
  const [selectedDate, setSelectedDate] = useState<string>(getTodayString());
  const [selected, setSelected] = useState<SelectedCell | null>(null);

  const { rows, loading, status, error, lastUpdated, refetch } = useMonitGridQuery({
    factUnit: DR_FACT_UNIT,
    source: "monitoring",
    window: "daily",
    date: selectedDate,
    endpoint: "processes",
  });

  const stats = useMemo(
    () => calculateStatsForKeys(rows, DR_LAYOUT_PROCESS_KEYS),
    [rows],
  );
  const lastText = formatTime(lastUpdated);

  return (
    <div className="h-screen bg-[radial-gradient(circle_at_top,#dbeafe_0%,#f8fafc_38%,#eef2f7_100%)] text-slate-900 flex flex-col overflow-hidden">
      <TopBar
        stats={stats}
        status={status}
        lastUpdated={lastText}
        error={error}
        onRefresh={refetch}
        title="호기별 작업 상태 모니터링"
        subtitle={DR_SUBTITLE}
        selectedDate={selectedDate}
        onDateChange={setSelectedDate}
        showStatusLegend
        hideStats
      />
      <div className="flex-1 overflow-auto">
        <MonitoringGridLayout
          rows={rows}
          loading={loading}
          layout={DR_LAYOUT_CONFIG}
          leftGridCols={DR_GRID_COLS}
          leftGridRows={DR_GRID_ROWS}
          gridSplit={DR_GRID_SPLIT}
          rowMinHeight={80}
          headerTint="#e2e8f0"
          headerAccent="#94a3b8"
          overflowBehavior="double-rows-minimal-compact"
          onCellClick={(cell, section) =>
            setSelected({ cell, accent: section.accent })
          }
        />
      </div>
      {selected && (
        <UnitDetailModal
          cell={selected.cell}
          accent={selected.accent}
          factUnit={DR_FACT_UNIT}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
