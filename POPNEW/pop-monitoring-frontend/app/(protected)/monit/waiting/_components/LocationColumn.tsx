// app/(protected)/monit/waiting/_components/LocationColumn.tsx

import type { WaitingCardData } from "../_lib/types";
import WaitingQueryCard from "./WaitingQueryCard";

/**
 * 위치(공정) 컬럼 — 헤더(위치명 + 호기 M대 · 대기 N건) + 카드 그리드.
 * span(부문 행 공용 칸 그리드에서 차지하는 칸 수, 기본 1)만큼 카드가
 * 내부 다열로 흐른다 — 대기 많은 위치가 넓은 칸을 받아 상단 조립도
 * 하단 기타와 같은 칸 폭을 공유한다 (레이아웃 개편 2026-07-14).
 * 데이터 폭증 시 내부 스크롤 (유실 없음 — AT waiting 관용구).
 * flex 컨테이너(위치 미매칭 섹션)에서도 그대로 동작한다(gridColumn 무시됨).
 */
export default function LocationColumn({
  title,
  cards,
  accent,
  span = 1,
}: {
  title: string;
  cards: WaitingCardData[];
  accent: string;
  span?: number;
}) {
  const unitCount = new Set(cards.map((c) => c.prodPlanSeq)).size;

  return (
    <section
      className="flex h-full min-h-0 min-w-0 flex-1 flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-[0_1px_2px_rgba(15,23,42,0.06)]"
      style={{ gridColumn: `span ${span} / span ${span}` }}
    >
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

      <div
        className="grid min-h-0 flex-1 auto-rows-min gap-2 overflow-y-auto"
        style={{ gridTemplateColumns: `repeat(${span}, minmax(0, 1fr))` }}
      >
        {cards.length === 0 ? (
          <div
            className="flex min-h-[120px] items-center justify-center rounded-xl border-[1.5px] border-dashed border-slate-300 bg-slate-100/60"
            style={{ gridColumn: "1 / -1" }}
          >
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
              className="min-w-0 [content-visibility:auto] [contain-intrinsic-size:auto_100px]"
            >
              <WaitingQueryCard card={card} />
            </div>
          ))
        )}
      </div>
    </section>
  );
}
