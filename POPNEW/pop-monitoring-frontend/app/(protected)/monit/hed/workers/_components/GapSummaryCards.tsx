// app/(protected)/monit/hed/workers/_components/GapSummaryCards.tsx
import KpiCard from "../../_components/KpiCard";
import type { TimeGapSummary } from "../_lib/gapTypes";

export default function GapSummaryCards({ summary }: { summary: TimeGapSummary }) {
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
      <KpiCard
        title="로스터 인원"
        value={String(summary.rosterCount)}
        unit="명"
        accent="#0f172a"
        note={`활성 ${summary.activeCount} · 장기미사용 ${summary.dormantCount}`}
      />
      <KpiCard
        title="미등록"
        value={String(summary.missingCount)}
        unit="명"
        accent="#e11d48"
        note="활성자 중 실적 0건"
      />
      <KpiCard
        title="미달"
        value={String(summary.shortCount)}
        unit="명"
        accent="#d97706"
        note="8:30 미만"
      />
      <KpiCard
        title="총 부족시간"
        value={summary.gapHours.toLocaleString()}
        unit="Mh"
        accent="#0284c7"
        note="활성자 부족분 합"
      />
    </div>
  );
}
