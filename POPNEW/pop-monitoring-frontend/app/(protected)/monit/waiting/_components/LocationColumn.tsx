// app/(protected)/monit/waiting/_components/LocationColumn.tsx

import type { WaitingCardData } from "../_lib/types";
import WaitingQueryCard from "./WaitingQueryCard";

/**
 * 위치(공정) 컬럼 — 헤더(위치명 + 호기 M대 · 대기 N건) + 카드 세로 스택.
 * 데이터 폭증 시 컬럼 내부 스크롤 (유실 없음 — AT waiting 관용구).
 */
export default function LocationColumn({
  title,
  cards,
  accent,
}: {
  title: string;
  cards: WaitingCardData[];
  accent: string;
}) {
  const unitCount = new Set(cards.map((c) => c.prodPlanSeq)).size;

  return (
    <section className="flex min-h-0 min-w-[220px] flex-1 flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
      <div className="flex shrink-0 items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="h-5 w-1.5 shrink-0 rounded-full"
            style={{ background: accent }}
            aria-hidden="true"
          />
          <span className="truncate text-[15px] font-extrabold tracking-tight text-slate-900">
            {title}
          </span>
        </div>
        <span className="shrink-0 rounded-lg bg-slate-200/70 px-2 py-0.5 text-[12px] font-bold text-slate-700 tabular-nums">
          호기 {unitCount} · 대기 {cards.length}
        </span>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
        {cards.length === 0 ? (
          <div className="flex min-h-[120px] items-center justify-center rounded-xl border-[1.5px] border-dashed border-slate-300 bg-slate-100/60">
            <span className="text-[12px] font-semibold text-slate-300">
              대기 없음
            </span>
          </div>
        ) : (
          cards.map((card, idx) => (
            // 네이티브 렌더 가상화 — 화면 밖 카드의 렌더/레이아웃을 브라우저가
            // 건너뜀(의존성·JS 윈도잉 0). contain-intrinsic-size는 미렌더 카드의
            // 자리 높이 추정(auto=최초 렌더 후 실측 기억). FU3 3,230카드 대응.
            <div
              key={`${card.prodPlanSeq}:${card.procLocSeq}:${card.procName}:${card.procSeq ?? `i${idx}`}`}
              className="[content-visibility:auto] [contain-intrinsic-size:auto_100px]"
            >
              <WaitingQueryCard card={card} />
            </div>
          ))
        )}
      </div>
    </section>
  );
}
