// app/(protected)/monit/at/_components/WaitingCard.tsx

import { formatYmd, type AtWaitingCard } from "../_lib/waiting";

/**
 * 대기 공정 카드 (컴팩트): 모델 / 플랜번호 / 공정명 / 계획수량 +
 * 계획시작일·경과일(D+n). 경과 데이터가 없으면 표기하지 않는다.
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

  return (
    <div
      className="flex min-w-0 flex-col gap-1 rounded-xl px-3.5 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.06)]"
      style={{ background: tint, border: "1px solid rgba(15,23,42,0.12)" }}
    >
      {/* 모델 + 플랜번호 + 계획수량 */}
      <div className="flex min-w-0 items-baseline gap-2 leading-[1.15]">
        <span className="overflow-hidden text-[18px] font-black tracking-[-0.02em] whitespace-nowrap text-ellipsis text-slate-900">
          {card.model}
        </span>
        <span className="shrink-0 font-mono text-[12px] font-semibold tabular-nums text-slate-500">
          {card.prodPlanNo}
        </span>
        <span className="ml-auto shrink-0 text-[13px] font-semibold text-slate-600">
          계획{" "}
          <span
            className="text-[16px] font-extrabold tabular-nums"
            style={{ color: accentDark }}
          >
            {card.plannedQty}
          </span>
        </span>
      </div>

      {/* 공정명 + 순번 + 대기 정보 */}
      <div className="flex min-w-0 items-center gap-2">
        <span className="truncate text-[14px] font-bold text-slate-700">
          {card.procName || "(공정명 미표기)"}
        </span>
        {card.procTypeProcNo && (
          <span className="shrink-0 rounded-md bg-white/70 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-slate-500">
            #{card.procTypeProcNo}
          </span>
        )}
        {card.startDate && (
          <span className="ml-auto shrink-0 text-[12px] font-semibold tabular-nums text-slate-500">
            계획시작 {formatYmd(card.startDate)}
          </span>
        )}
        {waitingDays != null && waitingDays >= 1 && (
          <span className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold tabular-nums text-amber-700">
            D+{waitingDays}
          </span>
        )}
      </div>
    </div>
  );
}
