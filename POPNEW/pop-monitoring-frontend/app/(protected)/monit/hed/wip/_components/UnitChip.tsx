// app/(protected)/monit/hed/wip/_components/UnitChip.tsx — 압축 카드(칸 안 밀집 배치용)
import type { WipUnit } from "../_lib/types";
import { badgeOf, FOSSIL_BADGE } from "../_lib/badge";

export default function UnitChip({ unit }: { unit: WipUnit }) {
  const badge = unit.fossil ? FOSSIL_BADGE : badgeOf(unit.staleDays);
  // 호기/로트번호 빈값(MPS 행 부재 등) 시 prodPlanSeq로 폴백
  const idNo = unit.serialNo || String(unit.prodPlanSeq);
  const title = unit.model ? `${unit.model} / #${idNo}` : `#${idNo}`;
  return (
    <div
      className="flex items-center gap-1.5 rounded border border-line bg-surface px-1.5 py-1"
      title={`${title} · 정체 ${unit.staleDays}일`}
    >
      <span className="min-w-0 flex-1 truncate text-[11px] font-semibold text-ink">{title}</span>
      <span className="shrink-0 text-[11px] font-bold text-ink">{unit.staleDays}일</span>
      <span className={`shrink-0 rounded border px-1 py-0.5 text-[9px] font-semibold ${badge.cls}`}>
        {badge.label}
      </span>
    </div>
  );
}
