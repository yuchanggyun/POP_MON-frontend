// app/(protected)/monit/fe/_components/IdlePanel.tsx

import type { FeCard } from "../_lib/types";
import { IDLE_ACCENT, IDLE_AREA, IDLE_NAME, IDLE_TINT } from "../_lib/constants";

/** 비가동 뮤트 리스트 패널 (카드 없는 텍스트 리스트) */
export default function IdlePanel({ cards }: { cards: FeCard[] }) {
  return (
    <section
      className="flex min-w-0 flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-[0_1px_2px_rgba(15,23,42,0.06)]"
      style={{ gridArea: IDLE_AREA }}
    >
      <div
        className="flex items-center justify-between gap-2 rounded-xl px-3 py-2"
        style={{ background: IDLE_TINT }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="h-6 w-1.5 shrink-0 rounded-full"
            style={{ background: IDLE_ACCENT }}
            aria-hidden="true"
          />
          <span className="truncate text-[clamp(16px,1.25vw,22px)] font-extrabold tracking-tight text-slate-600">
            {IDLE_NAME}
          </span>
        </div>
        <span
          className="shrink-0 rounded-lg px-2 py-1 text-[13px] font-bold tabular-nums"
          style={{ background: `${IDLE_ACCENT}1A`, color: IDLE_ACCENT }}
        >
          {cards.length}건
        </span>
      </div>

      <div className="flex flex-1 flex-col px-1.5 py-1">
        {cards.length === 0 && (
          <div
            className="m-auto text-[13px] font-semibold text-slate-300"
            aria-hidden="true"
          >
            —
          </div>
        )}
        {cards.map((card, idx) => (
          <div
            key={idx}
            className={`flex flex-col gap-1 px-1.5 py-2.5 ${
              idx > 0 ? "border-t border-slate-200" : ""
            }`}
          >
            <div className="flex min-w-0 items-baseline gap-1.5">
              <span className="truncate text-[15px] font-extrabold tracking-[-0.01em] text-slate-700">
                {card.model}
              </span>
              {card.serial && (
                <span className="shrink-0 text-[12px] font-bold tabular-nums text-slate-400">
                  #{card.serial}
                </span>
              )}
            </div>
            <div className="text-[13px] font-semibold tabular-nums text-slate-500">
              {card.workers}명 · {card.hours}h
            </div>
            {card.workerNames.length > 0 && (
              <div className="text-[12px] leading-normal font-medium text-slate-400">
                {card.workerNames.join(", ")}
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
