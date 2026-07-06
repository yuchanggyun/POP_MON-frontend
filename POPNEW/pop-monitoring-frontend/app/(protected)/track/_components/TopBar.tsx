// app/(protected)/track/_components/TopBar.tsx
"use client";

import { useNowClock } from "./useNowClock";

function fmtTime(d: Date) {
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

export default function TopBar({
  inProgressCount,
  autoCycleEnabled,
  cycleIndex,
  cycleTotal,
  onToggleAutoCycle,
  lastUpdated,
}: {
  inProgressCount: number;
  autoCycleEnabled: boolean;
  cycleIndex: number;
  cycleTotal: number;
  onToggleAutoCycle: () => void;
  lastUpdated: Date;
}) {
  const now = useNowClock(1000);

  return (
    <div className="h-16 bg-[#244a4a] text-white px-4 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <span className="text-2xl">✨</span>
        <h1 className="text-3xl font-extrabold tracking-tight">
          호기별 공정진행 현황
        </h1>
        <span className="ml-3 rounded-lg bg-white/15 px-3 py-1 text-lg font-bold">
          진행 중 {inProgressCount}건
        </span>
      </div>

      <div className="flex items-center gap-3">
        <button
          onClick={onToggleAutoCycle}
          className="rounded-lg border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold hover:bg-white/15 active:scale-[0.99] transition"
        >
          <span className="inline-flex items-center gap-2">
            <span
              className={[
                "h-2 w-2 rounded-full",
                autoCycleEnabled ? "bg-emerald-400" : "bg-slate-400",
              ].join(" ")}
            />
            자동 순환 5초 / {Math.min(cycleIndex + 1, cycleTotal)} / {cycleTotal}
          </span>
        </button>

        <div className="rounded-lg border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold">
          마지막 갱신 <span className="ml-2">{fmtTime(lastUpdated)}</span>
        </div>

        <div className="rounded-lg border border-white/20 bg-white/10 px-4 py-2 text-lg font-extrabold tabular-nums">
          {fmtTime(now)}
        </div>
      </div>
    </div>
  );
}
