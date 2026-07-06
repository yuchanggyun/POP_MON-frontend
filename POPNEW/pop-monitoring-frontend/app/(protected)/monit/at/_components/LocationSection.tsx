// app/(protected)/monit/at/_components/LocationSection.tsx

import { Fragment, type ReactNode } from "react";
import { darkenAccent } from "../_lib/parse";

/** renderCard에 주입되는 섹션 디자인 토큰 */
export type LocationSectionCardCtx = {
  tint: string;
  accentDark: string;
};

/**
 * 위치 섹션: 화이트 카드 + 악센트 세로바 + 건수 뱃지 (monit 확정 토큰).
 * 카드 타입은 제네릭 — 뷰(금일/실시간/공정대기)가 renderCard로 주입한다.
 */
export default function LocationSection<T>({
  title,
  cards,
  accent,
  tint,
  skeleton,
  className,
  getKey,
  renderCard,
}: {
  title: string;
  cards: T[];
  accent: string;
  tint: string;
  skeleton?: boolean;
  className?: string;
  getKey: (card: T) => string;
  renderCard: (card: T, ctx: LocationSectionCardCtx) => ReactNode;
}) {
  const accentDark = darkenAccent(accent);

  return (
    <section
      className={`flex min-w-0 flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-[0_1px_2px_rgba(15,23,42,0.06)] ${className ?? ""}`}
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
          <span className="truncate text-[clamp(16px,1.4vw,24px)] leading-tight font-extrabold tracking-tight text-slate-900">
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

      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {skeleton && cards.length === 0 && (
          <div
            className="min-h-[180px] flex-1 animate-pulse rounded-xl border border-transparent bg-[#EEF2F6]"
            aria-hidden="true"
          />
        )}

        {!skeleton && cards.length === 0 && (
          <div className="flex min-h-[180px] flex-1 items-center justify-center rounded-xl border-[1.5px] border-dashed border-slate-300 bg-slate-100/60">
            <span
              className="text-[13px] font-semibold text-slate-300"
              aria-hidden="true"
            >
              —
            </span>
          </div>
        )}

        {cards.map((card) => (
          <Fragment key={getKey(card)}>
            {renderCard(card, { tint, accentDark })}
          </Fragment>
        ))}
      </div>
    </section>
  );
}
