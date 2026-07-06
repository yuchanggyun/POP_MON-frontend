// app/(protected)/track/_components/LotListItem.tsx
"use client";

import type { LotSummary } from "./types";

export default function LotListItem({
  item,
  selected,
  onClick,
}: {
  item: LotSummary;
  selected: boolean;
  onClick: () => void;
}) {
  // 진행률 기준으로 상태 판단: 0%면 미진행, 100%면 완료, 나머지는 진행중
  const badge =
    item.progressPct === 0
      ? { text: "미진행", cls: "bg-slate-100 text-slate-700 border-slate-200" }
      : item.progressPct === 100
      ? { text: "완료", cls: "bg-blue-100 text-blue-700 border-blue-200" }
      : { text: "진행중", cls: "bg-emerald-100 text-emerald-700 border-emerald-200" };

  return (
    <button
      onClick={onClick}
      className={[
        "w-full text-left rounded-xl border p-3 transition shadow-sm",
        selected
          ? "border-emerald-400 bg-emerald-50 ring-2 ring-emerald-100"
          : "border-slate-200 bg-white hover:bg-slate-50",
      ].join(" ")}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-xs font-semibold text-slate-500">{item.lotCode}</div>
          <div className="text-2xl font-extrabold tracking-tight text-slate-900">
            {item.machineCode}
          </div>
          <div className="mt-1 text-xl font-bold text-slate-700">
            {String(item.sequence).padStart(4, "0")}
          </div>
        </div>

        <span className={["rounded-lg border px-3 py-1 text-sm font-bold", badge.cls].join(" ")}>
          {badge.text}
        </span>
      </div>

      <div className="mt-2">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>진행률: {item.progressPct}%</span>
          <span className="tabular-nums">{item.updatedAtText}</span>
        </div>
        <div className="mt-1 h-2 w-full rounded-full bg-slate-200 overflow-hidden">
          <div className="h-full bg-emerald-500" style={{ width: `${item.progressPct}%` }} />
        </div>
      </div>
    </button>
  );
}
