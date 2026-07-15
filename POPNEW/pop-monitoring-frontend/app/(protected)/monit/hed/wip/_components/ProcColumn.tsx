// app/(protected)/monit/hed/wip/_components/ProcColumn.tsx — 공정 위치 컬럼(헤더+카운트밴드+카드스택)
import type { WipUnit } from "../_lib/types";
import UnitCard from "./UnitCard";

interface Props {
  name: string;
  units: WipUnit[];
  unitLabel: string; // '대' | '로트'
}

export default function ProcColumn({ name, units, unitLabel }: Props) {
  return (
    <div className="flex w-44 shrink-0 flex-col gap-2">
      <div
        className="rounded-lg border border-teal-200 bg-teal-50 px-2 py-2 text-center text-xs font-bold text-teal-700"
        title={name}
      >
        <span className="line-clamp-2">{name}</span>
      </div>
      <div className="rounded border border-line bg-surface-2 py-1.5 text-center text-lg font-extrabold text-emerald-600">
        {units.length > 0 ? `${units.length} ${unitLabel}` : "-"}
      </div>
      <div className="flex flex-col gap-2">
        {units.map((u) => (
          <UnitCard key={u.prodPlanSeq} unit={u} />
        ))}
      </div>
    </div>
  );
}
