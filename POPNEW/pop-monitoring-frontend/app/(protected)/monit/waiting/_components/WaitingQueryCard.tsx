// app/(protected)/monit/waiting/_components/WaitingQueryCard.tsx

import type { WaitingCardData } from "../_lib/types";
import { badgeTier } from "../_lib/view";

/** yyyymmdd → "YY-MM-DD" (형식 불일치 시 원문) */
const formatYmd = (value: string | null): string =>
  value && /^\d{8}$/.test(value)
    ? `${value.slice(2, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`
    : (value ?? "-");

export default function WaitingQueryCard({ card }: { card: WaitingCardData }) {
  const tier = badgeTier(card.waitingDays);
  const partial = card.workStatusName === "부분진행";

  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
      {/* 기종/호기 + 품목명 */}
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

      {/* 대기 공정 + 최종 작업 공정 */}
      <div className="min-w-0 border-t border-slate-100 pt-1.5">
        <div className="truncate text-[12px] font-semibold text-slate-700">
          대기 공정: {card.procName}
          {card.procError && (
            <span className="ml-1 rounded bg-red-100 px-1 py-0.5 text-[10px] font-bold text-red-700">
              공정이상
            </span>
          )}
        </div>
        <div className="truncate text-[11px] font-medium text-slate-500">
          (최종 작업 공정){" "}
          {card.lastWorkProcName ?? "작업이력 없음"}
          {card.lastWorkDate ? ` · ${formatYmd(card.lastWorkDate)}` : ""}
        </div>
      </div>

      {/* 대기일수 + 뱃지 */}
      <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-1.5">
        <span className="text-[13px] font-bold text-slate-900 tabular-nums">
          대기일수 : {card.waitingDays ?? "-"} 일
        </span>
        <span
          className={`shrink-0 rounded-md px-2 py-1 text-[11px] font-bold ${tier.className}`}
        >
          {tier.label}
        </span>
      </div>

      {/* 부분진행이면 진행도 병기 (AT 관용구) */}
      {partial && (
        <div className="text-[11px] font-semibold text-blue-700 tabular-nums">
          부분진행 · 완성 {card.completedQty}/{card.plannedQty}
        </div>
      )}
    </div>
  );
}
