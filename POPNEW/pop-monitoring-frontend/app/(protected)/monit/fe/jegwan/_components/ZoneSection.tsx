// app/(protected)/monit/fe/jegwan/_components/ZoneSection.tsx

import { accentTextColor } from "../../../_shared/_components/GridCell";
import type { JegwanCard, JegwanZoneDef } from "../_lib/types";
import { EXTRA_ZONE_ACCENT, EXTRA_ZONE_TINT } from "../_lib/constants";
import JegwanCell from "./JegwanCell";

export default function ZoneSection({
  zone,
  cards,
  skeleton,
  onCardClick,
}: {
  zone: JegwanZoneDef;
  cards: JegwanCard[];
  skeleton?: boolean;
  onCardClick?: (card: JegwanCard, accent: string) => void;
}) {
  const hasCards = cards.length > 0;
  const accent = zone.accent ?? EXTRA_ZONE_ACCENT;
  const tint = zone.tint ?? EXTRA_ZONE_TINT;

  // 구역 라벨 존 (제관 지그 작업 / 출하대기장소) — 실적 카드 없음
  if (zone.labelOnly && !hasCards) {
    return (
      <section
        className="flex min-h-[190px] min-w-0 items-center justify-center rounded-2xl border border-slate-200 bg-white/70 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.06)]"
        style={{ gridArea: zone.area }}
      >
        <span className="text-[clamp(22px,2vw,34px)] font-extrabold tracking-[2px] text-slate-300">
          {zone.name}
        </span>
      </section>
    );
  }

  return (
    <section
      className="flex min-h-[190px] min-w-0 flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-[0_1px_2px_rgba(15,23,42,0.06)]"
      style={{ gridArea: zone.area }}
    >
      <div
        className="flex items-center justify-between gap-2 rounded-xl px-3 py-2"
        style={{ background: `${tint}99` }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="h-6 w-1.5 shrink-0 rounded-full"
            style={{ background: accent }}
            aria-hidden="true"
          />
          <span className="truncate text-[clamp(16px,1.25vw,24px)] leading-tight font-extrabold tracking-tight text-slate-900">
            {zone.name}
          </span>
        </div>
        <span
          className="shrink-0 rounded-lg px-2 py-1 text-[13px] font-bold tabular-nums"
          style={{ background: `${accent}1A`, color: accentTextColor(accent) }}
        >
          {cards.length}건
        </span>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-2 overflow-y-auto">
        {cards.map((card) => (
          <JegwanCell
            key={card.workSeq}
            card={card}
            accent={accent}
            onClick={
              onCardClick ? () => onCardClick(card, accent) : undefined
            }
          />
        ))}
        {skeleton && !hasCards && (
          <div className="h-[118px] animate-pulse rounded-xl bg-[#EEF2F6]" />
        )}
        {!skeleton && !hasCards && (
          <div className="flex min-h-[118px] items-center justify-center rounded-xl border-[1.5px] border-dashed border-slate-300 bg-slate-100/60">
            <span className="text-[13px] font-semibold text-slate-300" aria-hidden="true">
              —
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
