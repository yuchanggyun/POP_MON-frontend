// app/(protected)/monit/hed/workers/_components/SummaryCards.tsx
import KpiCard from "../../_components/KpiCard";
import type { WorkerStatusSummary } from "../_lib/types";

export default function SummaryCards({ summary }: { summary: WorkerStatusSummary }) {
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
      <KpiCard title="총 인원" value={String(summary.totalWorkers)} unit="명" accent="#e2e8f0" />
      <KpiCard
        title="작업인원"
        value={String(summary.activeWorkers)}
        unit="명"
        accent="#38bdf8"
        note="비가동 제외"
      />
      <KpiCard
        title="총 공수"
        value={summary.totalHours.toLocaleString()}
        unit="Mh"
        accent="#e2e8f0"
        note="비가동 포함"
      />
      <KpiCard
        title="총 투입 공수"
        value={summary.workHours.toLocaleString()}
        unit="Mh"
        accent="#34d399"
        note="비가동 제외"
      />
    </div>
  );
}
