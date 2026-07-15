// app/(protected)/monit/hed/wip/_components/UnitCard.tsx — 호기(로트) 카드
import type { WipUnit } from "../_lib/types";
import { badgeOf, FOSSIL_BADGE } from "../_lib/badge";

export default function UnitCard({ unit }: { unit: WipUnit }) {
  const badge = unit.fossil ? FOSSIL_BADGE : badgeOf(unit.staleDays);
  // 호기/로트번호 빈값(MPS 행 부재 등) 시 prodPlanSeq로 폴백 — "EHB30 / #" 방지
  const idNo = unit.serialNo || String(unit.prodPlanSeq);
  const title = unit.model ? `${unit.model} / #${idNo}` : `#${idNo}`;
  return (
    <div className="rounded-lg border border-slate-600/40 bg-slate-800/60 px-3 py-2 text-center shadow">
      <div className="truncate text-xs font-semibold text-slate-100" title={title}>
        {title}
      </div>
      <div className="mt-1 border-t border-slate-600/40 pt-1 text-xs text-slate-300">
        대기일수 : <span className="font-bold text-slate-100">{unit.staleDays}</span> 일
      </div>
      <span
        className={`mt-1 inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${badge.cls}`}
      >
        {badge.label}
      </span>
    </div>
  );
}
