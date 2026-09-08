// app/(protected)/monit/fe/_components/ProcCell.tsx

import type { FeCard, FeSectionVariant } from "../_lib/types";

function StatBlock({
  label,
  value,
  unit,
  accentDark,
  valueSize,
  align,
}: {
  label: string;
  value: string;
  unit: string;
  accentDark: string;
  valueSize: number;
  align?: "right";
}) {
  return (
    <div className={align === "right" ? "text-right" : undefined}>
      <span className="block text-[11px] font-semibold tracking-[0.08em] text-slate-600">
        {label}
      </span>
      <span
        className="font-extrabold tabular-nums"
        style={{ fontSize: valueSize, color: accentDark }}
      >
        {value}
      </span>
      <span className="ml-[3px] text-[13px] font-semibold text-slate-600">
        {unit}
      </span>
    </div>
  );
}

export default function ProcCell({
  card,
  tint,
  accentDark,
  variant,
  skeleton,
  onClick,
}: {
  card: FeCard | null;
  tint: string;
  accentDark: string;
  variant: FeSectionVariant;
  skeleton?: boolean;
  onClick?: () => void;
}) {
  const minHeight = variant === "compact" ? 118 : 142;

  if (skeleton) {
    return (
      <div
        className="min-w-0 animate-pulse rounded-xl border border-transparent bg-[#EEF2F6]"
        style={{ minHeight }}
      />
    );
  }

  if (!card) {
    return (
      <div
        className="flex min-w-0 items-center justify-center rounded-xl border-[1.5px] border-dashed border-slate-300 bg-slate-100/60"
        style={{ minHeight }}
      >
        <span className="text-[13px] font-semibold text-slate-300" aria-hidden="true">
          —
        </span>
      </div>
    );
  }

  const modelSize = variant === "compact" ? 19 : 24;
  const serialSize = variant === "compact" ? 13 : 16;
  const statSize = variant === "compact" ? 16 : 20;

  const interactive = !!onClick;

  return (
    <div
      className={`flex min-w-0 flex-col gap-1.5 rounded-xl px-3.5 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.06)] transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_18px_rgba(15,23,42,0.10)] ${
        interactive
          ? "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/70 focus-visible:ring-offset-1"
          : ""
      }`}
      style={{
        minHeight,
        background: tint,
        border: "1px solid rgba(15,23,42,0.12)",
      }}
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={
        interactive ? `${card.model} ${card.serial} 상세 보기` : undefined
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
      <div className="flex min-w-0 items-baseline gap-2 leading-[1.15]">
        <span
          className="overflow-hidden font-black tracking-[-0.02em] whitespace-nowrap text-ellipsis text-slate-900"
          style={{ fontSize: modelSize }}
        >
          {card.model}
        </span>
        {card.serial && (
          <span
            className="shrink-0 font-extrabold tabular-nums text-slate-600"
            style={{ fontSize: serialSize }}
          >
            #{card.serial}
          </span>
        )}
      </div>
      <div className="truncate text-[13px] font-semibold text-slate-600">
        {card.procName}
      </div>
      <div className="mt-auto flex justify-between gap-3">
        <StatBlock
          label="작업인원"
          value={card.workers}
          unit="명"
          accentDark={accentDark}
          valueSize={statSize}
        />
        <StatBlock
          label="작업시간"
          value={card.hours}
          unit="h"
          accentDark={accentDark}
          valueSize={statSize}
          align="right"
        />
      </div>
    </div>
  );
}
