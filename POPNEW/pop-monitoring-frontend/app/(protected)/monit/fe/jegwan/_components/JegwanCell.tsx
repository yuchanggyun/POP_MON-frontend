// app/(protected)/monit/fe/jegwan/_components/JegwanCell.tsx

import type { JegwanCard } from "../_lib/types";
import { STATUS_FALLBACK, STATUS_STYLES } from "../_lib/constants";

export default function JegwanCell({ card }: { card: JegwanCard }) {
  const st = STATUS_STYLES[card.workStatus] ?? STATUS_FALLBACK;
  const workerText = card.workers
    .map((w) => w.name)
    .filter(Boolean)
    .join(", ");

  return (
    <div
      className="rounded-md border border-[#33456B] bg-[#1D2A47] px-2.5 py-2"
      style={{ borderLeft: `5px solid ${st.bg}` }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[clamp(14px,1.05vw,18px)] font-black tracking-[-0.02em] text-white">
          {card.modelName || "-"}/{card.serialNo || "-"}
        </span>
        {card.dan && (
          <span className="rounded-full bg-[#33456B] px-2 py-px text-[12px] font-extrabold text-[#CFDCF2]">
            {card.dan}
          </span>
        )}
        <span
          className="ml-auto rounded px-2 py-0.5 text-[12px] font-black whitespace-nowrap"
          style={{ background: st.bg, color: st.fg }}
        >
          {st.label}
        </span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-3 text-[13px] font-bold text-[#B9C7DD]">
        <span>👷 {card.workerCount}명</span>
        <span>⏱ {card.totalHours.toFixed(1)}h</span>
        {workerText && (
          <span className="font-semibold text-[#8FA2C0]">{workerText}</span>
        )}
      </div>
    </div>
  );
}
