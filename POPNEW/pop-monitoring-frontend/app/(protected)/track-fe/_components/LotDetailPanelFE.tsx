// app/(protected)/track-fe/_components/LotDetailPanelFE.tsx
"use client";

import LotHeader from "@/app/(protected)/track/_components/LotHeader";
import ProcessTimeline from "@/app/(protected)/track/_components/ProcessTimeline";
import EmptyState from "@/app/(protected)/track/_components/EmptyState";
import type { LotDetailFE } from "./types";

export default function LotDetailPanelFE({ detail }: { detail: LotDetailFE | null }) {
  if (!detail) return <EmptyState />;

  return (
    <div className="h-full overflow-y-auto">
      <div className="p-3">
        <div className="rounded-xl border border-[#244a4a] bg-[#244a4a] shadow-sm overflow-hidden">
          {/* ✅ rightBox만 총 공수로 바꿔치기 */}
          <LotHeader
            detail={detail}
            rightBox={{ label: "총 공수", value: detail.totalHoursText }}
          />

          <div className="bg-slate-100 p-3">
            {/* ✅ 기존 타임라인 그대로 */}
            <ProcessTimeline processes={detail.processes} />
          </div>
        </div>
      </div>
    </div>
  );
}
