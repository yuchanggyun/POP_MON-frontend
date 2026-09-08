// app/(protected)/monit/fe/jegwan/_components/JegwanCell.tsx

import { accentTextColor } from "../../../_shared/_components/GridCell";
import type { JegwanCard } from "../_lib/types";
import { STATUS_FALLBACK, STATUS_STYLES } from "../_lib/constants";

function StatBlock({
  label,
  value,
  unit,
  accent,
  align,
}: {
  label: string;
  value: string;
  unit: string;
  accent: string;
  align?: "right";
}) {
  return (
    <div className={align === "right" ? "text-right" : undefined}>
      <span className="block text-[11px] font-semibold tracking-[0.08em] text-slate-600">
        {label}
      </span>
      <span
        className="text-[18px] font-extrabold tabular-nums"
        style={{ color: accentTextColor(accent) }}
      >
        {value}
      </span>
      <span className="ml-1 text-[13px] font-semibold text-slate-600">
        {unit}
      </span>
    </div>
  );
}

export default function JegwanCell({
  card,
  accent,
  onClick,
}: {
  card: JegwanCard;
  accent: string;
  onClick?: () => void;
}) {
  const st = STATUS_STYLES[card.workStatus] ?? STATUS_FALLBACK;
  const workerText = card.workers
    .map((w) => w.name)
    .filter(Boolean)
    .join(", ");

  const interactive = !!onClick;

  return (
    <div
      className={`flex min-w-0 flex-col gap-1.5 rounded-xl border px-3.5 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.06)] ${st.cellClassName} ${
        interactive
          ? "cursor-pointer transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_18px_rgba(15,23,42,0.10)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70 focus-visible:ring-offset-1"
          : ""
      }`}
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={
        interactive
          ? `${card.modelName} ${card.serialNo} 상세 보기`
          : undefined
      }
      onClick={onClick}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
    >
      <div className="flex min-w-0 items-center gap-2 leading-[1.15]">
        <span className="overflow-hidden text-[19px] font-black tracking-[-0.02em] whitespace-nowrap text-ellipsis text-slate-900">
          {card.modelName || "-"}
        </span>
        {card.serialNo && (
          <span className="shrink-0 text-[14px] font-extrabold tabular-nums text-slate-600">
            #{card.serialNo}
          </span>
        )}
        <span
          className={`ml-auto inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[12px] font-bold ${st.badgeClassName}`}
        >
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${st.dotClassName}`}
            aria-hidden="true"
          />
          {st.label}
        </span>
      </div>

      <div className="flex min-w-0 items-center gap-2 text-[13px] font-semibold text-slate-600">
        {card.dan && (
          <span
            className="shrink-0 rounded-md px-2 py-0.5 text-[12px] font-bold"
            style={{
              background: `${accent}1A`,
              color: accentTextColor(accent),
            }}
          >
            {card.dan}
          </span>
        )}
        {workerText && <span className="truncate">{workerText}</span>}
      </div>

      <div className="mt-auto flex justify-between gap-3">
        <StatBlock
          label="작업인원"
          value={String(card.workerCount)}
          unit="명"
          accent={accent}
        />
        <StatBlock
          label="투입공수"
          value={card.totalHours.toFixed(1)}
          unit="h"
          accent={accent}
          align="right"
        />
      </div>
    </div>
  );
}
