// app/(protected)/monit/_shared/_components/StatCard.tsx

export type StatCardIcon = "process" | "workers" | "standard" | "hours";

const ICON_PATHS: Record<StatCardIcon, React.ReactNode> = {
  process: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1" />
    </>
  ),
  workers: (
    <>
      <circle cx="9" cy="7" r="4" />
      <path d="M2 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2" />
      <path d="M16 3.6a4 4 0 0 1 0 6.8M22 21v-2a4 4 0 0 0-3-3.85" />
    </>
  ),
  standard: (
    <>
      <path d="M3 17 17 3l4 4L7 21H3z" />
      <path d="M7 13l4 4M11 9l4 4M15 5l4 4" />
    </>
  ),
  hours: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 3" />
    </>
  ),
};

export default function StatCard({
  label,
  value,
  unit,
  accent,
  icon,
}: {
  label: string;
  value: string;
  unit?: string;
  accent: string;
  icon: StatCardIcon;
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-3 bg-white rounded-xl border border-slate-200 shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg"
        style={{ backgroundColor: `${accent}14`, color: accent }}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {ICON_PATHS[icon]}
        </svg>
      </span>
      <div>
        <div className="text-[11px] tracking-[0.08em] text-slate-500 font-semibold">
          {label}
        </div>
        <div
          className="text-[24px] font-extrabold tabular-nums leading-tight"
          style={{ color: accent }}
        >
          {value}
          {unit && (
            <span className="ml-1 text-[13px] font-semibold text-slate-500">{unit}</span>
          )}
        </div>
      </div>
    </div>
  );
}
