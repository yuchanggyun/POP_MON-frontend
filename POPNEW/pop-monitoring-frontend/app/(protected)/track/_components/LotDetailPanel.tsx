// app/(protected)/track/_components/LotDetailPanel.tsx
"use client";

import type { LotDetail } from "./types";
import LotHeader from "./LotHeader";
import ProcessTimeline from "./ProcessTimeline";
import EmptyState from "./EmptyState";

export default function LotDetailPanel({ detail }: { detail: LotDetail | null }) {
  if (!detail) return <EmptyState />;

  return (
    <div className="h-full overflow-y-auto">
      <div className="p-3">
        <div className="rounded-xl border border-[#244a4a] bg-[#244a4a] shadow-sm overflow-hidden">
          <LotHeader detail={detail} />
          <div className="bg-slate-100 p-3">
            <ProcessTimeline processes={detail.processes} />
          </div>
        </div>
      </div>
    </div>
  );
}
