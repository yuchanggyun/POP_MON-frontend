// app/(protected)/monit/hed/wip/_components/ProcSlot.tsx — 레이아웃 한 칸(헤더 + 스크롤 본문)
import type { SlotView } from "../_lib/layout";
import UnitChip from "./UnitChip";

export default function ProcSlot({ view, unitLabel }: { view: SlotView; unitLabel: string }) {
  const { slot, units } = view;
  return (
    <div
      className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border border-line"
      style={{ gridArea: slot.gridArea, background: `${slot.tint}99` }}
    >
      <div
        className="flex shrink-0 items-center justify-between gap-1 px-2 py-1 text-[11px] font-bold text-white"
        style={{ background: slot.accent }}
      >
        <span className="min-w-0 truncate" title={slot.title}>{slot.title}</span>
        <span className="shrink-0 rounded bg-white/25 px-1.5">
          {units.length > 0 ? `${units.length} ${unitLabel}` : "-"}
        </span>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-1">
        {units.map((u) => (
          <UnitChip key={u.prodPlanSeq} unit={u} />
        ))}
      </div>
    </div>
  );
}
