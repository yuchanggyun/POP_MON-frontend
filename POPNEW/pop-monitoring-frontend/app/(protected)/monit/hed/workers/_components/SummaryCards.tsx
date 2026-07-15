// app/(protected)/monit/hed/workers/_components/SummaryCards.tsx
import KpiCard from "../../_components/KpiCard";
import type { WorkerStatusSummary } from "../_lib/types";

export default function SummaryCards({ summary }: { summary: WorkerStatusSummary }) {
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
      <KpiCard title="총 인원" value={String(summary.totalWorkers)} unit="명" accent="#0f172a" />
      <KpiCard
        title="작업인원"
        value={String(summary.activeWorkers)}
        unit="명"
        accent="#0284c7"
        note="비가동 제외"
      />
      <KpiCard
        title="총 공수"
        value={summary.totalHours.toLocaleString()}
        unit="Mh"
        accent="#0f172a"
        note="비가동 포함"
      />
      <KpiCard
        title="총 투입 공수"
        value={summary.workHours.toLocaleString()}
        unit="Mh"
        accent="#059669"
        note="비가동 제외"
      />
    </div>
  );
}
