// app/(protected)/monit/at/_components/WaitingCard.tsx

import {
  STATUS_BADGE_CLASSES,
  STATUS_BADGE_FALLBACK,
} from "../_lib/constants";
import { formatYmd, type AtWaitingCard } from "../_lib/waiting";

/** 상태 도트 색 (STATUS_BADGE 틴트 문법과 짝) */
const STATUS_DOT_CLASSES: Record<string, string> = {
  미진행: "bg-amber-500",
  부분진행: "bg-blue-500",
  공정이상: "bg-red-500",
};
const STATUS_DOT_FALLBACK = "bg-slate-400";

/** 상태뱃지 표기: 공정이상 우선, '미진행'은 보드 범례 용어 '대기'로 */
const statusKey = (card: AtWaitingCard): string =>
  card.procError ? "공정이상" : card.workStatusName;
const statusLabel = (card: AtWaitingCard): string => {
  const key = statusKey(card);
  return key === "미진행" ? "대기" : key;
};

const isPartial = (card: AtWaitingCard): boolean =>
  card.workStatusName === "부분진행";

/**
 * 대기 공정 카드 (3행, 4K 전광판 가독 기준 2026-07-06 최종 확정):
 * 1행 = 모델(24px/900 — 사용자 한 단계 축소 지시) + 상태뱃지(대기/부분진행,
 *       16px 틴트+도트) + 수량(24px 악센트 — 부분진행은 완성/계획)
 * 2행 = 공정명(16px/700) + #순번
 * 3행 = 생산계획번호 · 계획시작일(16px 뮤트 tabular) + D+n 뱃지(n≥1만)
 */
export default function WaitingCard({
  card,
  tint,
  accentDark,
}: {
  card: AtWaitingCard;
  tint: string;
  accentDark: string;
}) {
  const waitingDays = card.waitingDays;
  const qtyText = isPartial(card)
    ? `${card.completedQty}/${card.plannedQty}`
    : String(card.plannedQty);

  return (
    <div
      data-proc-key={card.key}
      className="flex min-w-0 flex-col gap-1.5 rounded-xl px-3 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.06)]"
      style={{ background: tint, border: "1px solid rgba(15,23,42,0.12)" }}
    >
      {/* 1행: 모델 + 상태뱃지 + 수량(부분진행 = 완성/계획) */}
      <div className="flex min-w-0 items-center gap-2 leading-[1.15]">
        <span className="truncate text-[24px] font-black tracking-[-0.02em] text-slate-900">
          {card.model}
        </span>
        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-0.5 text-[16px] leading-none font-bold ${
            STATUS_BADGE_CLASSES[statusKey(card)] ?? STATUS_BADGE_FALLBACK
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              STATUS_DOT_CLASSES[statusKey(card)] ?? STATUS_DOT_FALLBACK
            }`}
            aria-hidden="true"
          />
          {statusLabel(card)}
        </span>
        <span
          className="ml-auto shrink-0 text-[24px] font-extrabold tabular-nums"
          style={{ color: accentDark }}
          title={
            isPartial(card)
              ? `완성 ${card.completedQty} / 계획 ${card.plannedQty}`
              : `계획수량 ${card.plannedQty}`
          }
        >
          {qtyText}
        </span>
      </div>

      {/* 2행: 공정명 + 순번 */}
      <div className="flex min-w-0 items-center gap-1.5 leading-[1.2]">
        <span className="truncate text-[16px] font-bold text-slate-700">
          {card.procName || "(공정명 미표기)"}
        </span>
        {card.procTypeProcNo && (
          <span className="shrink-0 text-[16px] font-semibold tabular-nums text-slate-500">
            #{card.procTypeProcNo}
          </span>
        )}
      </div>

      {/* 3행: 생산계획번호 · 계획시작일 + 지연 뱃지 */}
      <div className="flex min-w-0 items-center gap-1.5 leading-[1.2]">
        <span className="truncate font-mono text-[16px] font-semibold tabular-nums text-slate-500">
          {card.prodPlanNo}
        </span>
        {card.startDate && (
          <>
            <span className="shrink-0 text-[16px] text-slate-400" aria-hidden="true">
              ·
            </span>
            <span className="shrink-0 text-[16px] font-semibold tabular-nums text-slate-500">
              {formatYmd(card.startDate)}
            </span>
          </>
        )}
        {waitingDays != null && waitingDays >= 1 && (
          <span className="ml-auto shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[16px] leading-none font-bold tabular-nums text-amber-700">
            D+{waitingDays}
          </span>
        )}
      </div>
    </div>
  );
}
