// app/(protected)/monit/at/_components/WaitingLocationSection.tsx

import { darkenAccent } from "../_lib/parse";
import type { AtWaitingCard } from "../_lib/waiting";
import WaitingCard from "./WaitingCard";

/**
 * 컬럼당 최대 카드 행수 (4K 2160px 기준 실측 산정 2026-07-06):
 * 가용높이 ≈ 1922px, 3행 카드 pitch ≈ 114px → 16행. 초과분은 내부 열 추가.
 */
const MAX_ROWS_PER_COL = 16;
const MIN_COLS = 1;
const MAX_COLS = 4;

/** 카드 수 → 섹션 내부 열수 (1~4열) — 위치 컬럼 폭 비례 배분의 기준값 */
export const waitingGridCols = (count: number): number =>
  Math.min(MAX_COLS, Math.max(MIN_COLS, Math.ceil(count / MAX_ROWS_PER_COL)));

/**
 * 공정 대기 전용 위치 섹션 (금일/실시간의 LocationSection과 분리 — 공용 표시 불변):
 * - 헤더: accent 세로바 + 위치명 + "호기 M대 · 대기 N건" 뱃지 (기존 문법 유지)
 * - 본문: cols 열 내부 그리드 (한 화면 수용). 데이터 폭증일은
 *   min-h-0 + overflow-y-auto로 컬럼 내부 스크롤 강등 (유실 없음).
 */
export default function WaitingLocationSection({
  title,
  cards,
  accent,
  tint,
  cols,
  skeleton,
  className,
}: {
  title: string;
  cards: AtWaitingCard[];
  accent: string;
  tint: string;
  /** 내부 카드 열수 — 미지정 시 waitingGridCols(cards.length) */
  cols?: number;
  skeleton?: boolean;
  className?: string;
}) {
  const accentDark = darkenAccent(accent);
  const unitCount = new Set(cards.map((card) => card.prodPlanSeq)).size;
  const gridCols = cols ?? waitingGridCols(cards.length);

  return (
    <section
      className={`flex min-h-0 min-w-0 flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-[0_1px_2px_rgba(15,23,42,0.06)] ${className ?? ""}`}
    >
      <div
        className="flex shrink-0 items-center justify-between gap-2 rounded-xl px-3 py-2"
        style={{ background: `${tint}99` }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="h-6 w-1.5 shrink-0 rounded-full"
            style={{ background: accent }}
            aria-hidden="true"
          />
          <span className="truncate text-[clamp(20px,1.4vw,28px)] leading-tight font-extrabold tracking-tight text-slate-900">
            {title}
          </span>
        </div>
        <span
          className="shrink-0 rounded-lg px-2 py-1 text-[16px] font-bold tabular-nums"
          style={{ background: `${accent}1A`, color: accentDark }}
        >
          호기 {unitCount}대 · 대기 {cards.length}건
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {skeleton && cards.length === 0 && (
          <div
            className="min-h-[180px] animate-pulse rounded-xl border border-transparent bg-[#EEF2F6]"
            aria-hidden="true"
          />
        )}

        {!skeleton && cards.length === 0 && (
          <div className="flex min-h-[180px] items-center justify-center rounded-xl border-[1.5px] border-dashed border-slate-300 bg-slate-100/60">
            <span
              className="text-[13px] font-semibold text-slate-300"
              aria-hidden="true"
            >
              —
            </span>
          </div>
        )}

        {cards.length > 0 && (
          <div
            className="grid gap-2"
            style={{
              gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))`,
            }}
          >
            {cards.map((card) => (
              <WaitingCard
                key={card.key}
                card={card}
                tint={tint}
                accentDark={accentDark}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
