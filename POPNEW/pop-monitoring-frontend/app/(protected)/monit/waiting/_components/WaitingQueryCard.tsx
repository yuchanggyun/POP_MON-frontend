// app/(protected)/monit/waiting/_components/WaitingQueryCard.tsx

import type { WaitingCardData } from "../_lib/types";
import { badgeTier } from "../_lib/view";
import { formatYmd } from "../_lib/format";

/**
 * A · 헤드라인형 — 위계 1순위 "무엇이 밀렸나(호기·품목)".
 * 좌측 정체색 바 + 헤더(좌: 호기/품목, 우: 대기일수 큰 숫자·정체 문구) +
 * 대기공정(공정이상 칩) + 최종작업(부분진행 진행도).
 */
export default function WaitingQueryCard({ card }: { card: WaitingCardData }) {
  const tier = badgeTier(card.waitingDays);
  const partial = card.workStatusName === "부분진행";

  return (
    <div className="flex min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
      {/* 좌측 정체색 액센트 바 */}
      <div className={`w-[5px] shrink-0 ${tier.barClass}`} aria-hidden="true" />

      <div className="min-w-0 flex-1 px-3 py-2.5">
        {/* 헤더: 좌 호기/품목(무엇) · 우 대기일수(얼마나) */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-[16px] font-black tracking-tight text-slate-900">
              {card.modelName} / {card.serialNo}
            </div>
            {card.itemName && (
              <div className="truncate text-[12px] font-bold text-slate-600">
                {card.itemName}
              </div>
            )}
          </div>
          <div className="shrink-0 text-right">
            <div
              className={`text-[22px] font-black leading-none tabular-nums ${tier.textClass}`}
            >
              {card.waitingDays ?? "-"}
              {card.waitingDays != null && (
                <span className="text-[12px] font-bold"> 일</span>
              )}
            </div>
            <div className={`mt-0.5 text-[10px] font-extrabold ${tier.textClass}`}>
              {tier.label}
            </div>
          </div>
        </div>

        {/* 대기 공정 (+ 공정이상) */}
        <div className="mt-2 truncate border-t border-slate-100 pt-2 text-[11.5px] text-slate-700">
          <span className="font-bold">대기공정</span> {card.procName}
          {card.procError && (
            <span className="ml-1 rounded bg-red-100 px-1 py-0.5 text-[10px] font-bold text-red-700">
              공정이상
            </span>
          )}
        </div>

        {/* 최종 작업 공정 · 날짜 (부분진행이면 우측 진행도) */}
        <div className="flex items-center justify-between gap-2">
          <div className="truncate text-[10.5px] font-medium text-slate-500">
            최종 {card.lastWorkProcName ?? "작업이력 없음"}
            {card.lastWorkDate ? ` · ${formatYmd(card.lastWorkDate)}` : ""}
          </div>
          {partial && (
            <div className="shrink-0 text-[10px] font-extrabold text-blue-700 tabular-nums">
              부분 {card.completedQty}/{card.plannedQty}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
