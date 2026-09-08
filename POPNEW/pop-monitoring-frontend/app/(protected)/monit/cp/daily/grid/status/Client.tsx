// app/(protected)/monit/cp/daily/grid/status/Client.tsx
"use client";

import { useMemo, useState } from "react";
import type { ProcData } from "../../../../_shared/_lib/types";
import { useMonitGridQuery } from "../../../../_shared/_hooks/useMonitGridQuery";
import { calculateStatsForKeys, formatTime } from "../../../../_shared/_lib/utils";
import TopBar from "../../../../_shared/_components/TopBar";
import UnitDetailModal from "../../../../_shared/_components/UnitDetailModal";
import DailyMonitoringGridLayout  from "./_components/DailyMonitoringGridLayout";

import {
  DAILY_LAYOUT_CONFIG,
  DAILY_LAYOUT_PROCESS_KEYS,
} from "./_config/statusLayout";


// 오늘 날짜를 YYYY-MM-DD 형식으로 반환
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
    source: "monitoring",
    window: "daily",
    date: selectedDate,
    endpoint: "processes",
  });

  const stats = useMemo(
    () => calculateStatsForKeys(rows, DAILY_LAYOUT_PROCESS_KEYS),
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
        subtitle="CP 조립 라인"
        selectedDate={selectedDate}
        onDateChange={setSelectedDate}
        showStatusLegend
        hideStats
      />
      <div className="flex-1 overflow-auto">
        <DailyMonitoringGridLayout
          rows={rows}
          loading={loading}
          layout={DAILY_LAYOUT_CONFIG}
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
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
