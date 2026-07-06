// app/(protected)/track/_components/TrackLayout.tsx
"use client";

import type { ReactNode } from "react";

export default function TrackLayout({
  left,
  right,
}: {
  left: ReactNode;
  right: ReactNode;
}) {
  return (
    <div className="h-[calc(100dvh-64px)] px-3 pb-3">
      <div className="h-full rounded-xl border border-slate-300 bg-white shadow-sm overflow-hidden">
        <div className="flex h-full">
          <aside className="w-[320px] shrink-0 border-r border-slate-200 bg-slate-50">
            {left}
          </aside>
          <main className="flex-1 bg-slate-100 overflow-hidden">{right}</main>
        </div>
      </div>
    </div>
  );
}
