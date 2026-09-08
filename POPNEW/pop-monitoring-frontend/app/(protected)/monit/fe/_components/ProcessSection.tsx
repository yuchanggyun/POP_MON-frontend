// app/(protected)/monit/fe/_components/ProcessSection.tsx

import type { FeCard, FeSectionVariant } from "../_lib/types";
import { darkenAccent } from "../_lib/parse";
import ProcCell from "./ProcCell";

export default function ProcessSection({
  title,
  cards,
  tint,
  accent,
  cols,
  minRows,
  variant,
  gridArea,
  skeleton,
  onCardClick,
}: {
  title: string;
  cards: FeCard[];
  tint: string;
  accent: string;
  cols: number;
  minRows: number;
  variant: FeSectionVariant;
  gridArea: string;
  skeleton?: boolean;
  onCardClick?: (card: FeCard) => void;
}) {
  const accentDark = darkenAccent(accent);
  const slotCount = Math.max(cards.length, cols * minRows);
  const slots: (FeCard | null)[] = [...cards];
  while (slots.length < slotCount) slots.push(null);

  return (
    <section
      className="flex min-w-0 flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-[0_1px_2px_rgba(15,23,42,0.06)]"
      style={{ gridArea }}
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
            {title}
          </span>
        </div>
        <span
          className="shrink-0 rounded-lg px-2 py-1 text-[13px] font-bold tabular-nums"
          style={{ background: `${accent}1A`, color: accentDark }}
        >
          {cards.length}건
        </span>
      </div>

      <div
        className="grid min-w-0 flex-1 gap-2"
        style={{
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          gridAutoRows: "minmax(0, 1fr)",
        }}
      >
        {slots.map((card, idx) => (
          <ProcCell
            key={idx}
            card={card}
            tint={tint}
            accentDark={accentDark}
            variant={variant}
            skeleton={skeleton && !card}
            onClick={card && onCardClick ? () => onCardClick(card) : undefined}
          />
        ))}
      </div>
    </section>
  );
}
