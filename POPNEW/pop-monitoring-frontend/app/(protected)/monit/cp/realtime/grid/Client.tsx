// app/(protected)/monit/cp/realtime/grid/Client.tsx
"use client";

import { useMemo } from "react";
import { useMonitGridQuery } from "../../../_shared/_hooks/useMonitGridQuery";
import { calculateStatsForKeys, formatTime } from "../../../_shared/_lib/utils";
import TopBar from "../../../_shared/_components/TopBar";
import MonitoringGridLayout from "../../../_shared/_components/monitoring/MonitoringGridLayout";
import { LAYOUT_CONFIG, LAYOUT_PROCESS_KEYS } from "../../_config/monitoringLayout";

export default function RealtimeGridClient() {
  const { rows, loading, status, error, lastUpdated, refetch } = useMonitGridQuery({
    source: "monitoring",
  });

  const stats = useMemo(
    () => calculateStatsForKeys(rows, LAYOUT_PROCESS_KEYS),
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
        subtitle="CP 조립 라인"
      />
      <MonitoringGridLayout rows={rows} loading={loading} layout={LAYOUT_CONFIG} />
    </div>
  );
}
