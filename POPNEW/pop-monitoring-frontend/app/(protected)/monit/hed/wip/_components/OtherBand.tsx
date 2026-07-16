// app/(protected)/monit/hed/wip/_components/OtherBand.tsx — 맵 슬롯 없는 위치(재공>0)만 자동 나열
import type { OtherGroup } from "../_lib/layout";
import UnitChip from "./UnitChip";

const stripBuPrefix = (name: string): string => name.replace(/^(FE|CP|AT)_/, "");

export default function OtherBand({
  groups,
  unitLabel,
}: {
  groups: OtherGroup[];
  unitLabel: string;
}) {
  if (groups.length === 0) return null;
  return (
    <section className="shrink-0 rounded-lg border border-line bg-surface p-3">
      <h2 className="mb-2 text-xs font-bold text-ink-muted">
        기타 공정 (레이아웃 외 위치 {groups.length}곳)
      </h2>
      <div className="flex flex-wrap gap-3">
        {groups.map((g) => (
          <div key={g.procLocSeq} className="w-52 rounded border border-line bg-page p-2">
            <div className="mb-1 flex items-center justify-between gap-1 text-[11px] font-semibold text-ink">
              <span className="min-w-0 truncate" title={g.procLocName}>
                {stripBuPrefix(g.procLocName)}
              </span>
              <span className="shrink-0 text-ink-muted">
                {g.units.length} {unitLabel}
              </span>
            </div>
            <div className="flex flex-col gap-1">
              {g.units.map((u) => (
                <UnitChip key={u.prodPlanSeq} unit={u} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
