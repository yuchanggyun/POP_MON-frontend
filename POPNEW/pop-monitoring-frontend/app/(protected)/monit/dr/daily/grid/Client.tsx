// app/(protected)/monit/dr/daily/grid/Client.tsx
"use client";

import { useMemo, useState } from "react";
import type { ProcData } from "../../../_shared/_lib/types";
import { useMonitGridQuery } from "../../../_shared/_hooks/useMonitGridQuery";
import { calculateStatsForKeys, formatTime } from "../../../_shared/_lib/utils";
import TopBar from "../../../_shared/_components/TopBar";
import MonitoringGridLayout from "../../../_shared/_components/monitoring/MonitoringGridLayout";
import UnitDetailModal from "../../../_shared/_components/UnitDetailModal";
import {
  DR_GRID_COLS,
  DR_GRID_ROWS,
  DR_GRID_SPLIT,
  DR_LAYOUT_CONFIG,
  DR_LAYOUT_PROCESS_KEYS,
} from "../../_config/drLayout";
import { DR_FACT_UNIT, DR_SUBTITLE } from "../../_lib/constants";

const getTodayString = (): string => {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

type SelectedCell = { cell: ProcData; accent: string };

export default function DailyGridClient() {
  const [selectedDate, setSelectedDate] = useState<string>(getTodayString());
  const [selected, setSelected] = useState<SelectedCell | null>(null);

  const { rows, loading, status, error, lastUpdated, refetch } = useMonitGridQuery({
    factUnit: DR_FACT_UNIT,
    source: "monitoring",
    window: "daily",
    date: selectedDate,
  });

  const stats = useMemo(
    () => calculateStatsForKeys(rows, DR_LAYOUT_PROCESS_KEYS),
    [rows],
  );
  const lastText = formatTime(lastUpdated);

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-slate-900 flex flex-col">
      <TopBar
        stats={stats}
        status={status}
        lastUpdated={lastText}
        error={error}
        onRefresh={refetch}
        title="금일 생산 공정 모니터링"
        subtitle={DR_SUBTITLE}
        selectedDate={selectedDate}
        onDateChange={setSelectedDate}
      />
      <MonitoringGridLayout
        rows={rows}
        loading={loading}
        layout={DR_LAYOUT_CONFIG}
        leftGridCols={DR_GRID_COLS}
        leftGridRows={DR_GRID_ROWS}
        gridSplit={DR_GRID_SPLIT}
        cellVariant="minimal-stat"
        overflowBehavior="double-rows-minimal-compact"
        onCellClick={(cell, section) =>
          setSelected({ cell, accent: section.accent })
        }
      />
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
