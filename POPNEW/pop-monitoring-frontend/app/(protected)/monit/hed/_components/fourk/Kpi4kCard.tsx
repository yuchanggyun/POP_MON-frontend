// app/(protected)/monit/hed/_components/fourk/Kpi4kCard.tsx
// 4K 네이티브 KPI 카드 — 1920 KpiCard와 동일 인터페이스, 스케일만 4K
interface Props {
  title: string;
  value: string;
  unit?: string;
  accent: string; // 값 색 (목업 매핑)
  extra?: { value: string; unit?: string; accent: string } | null; // "145대 / 52%" 두번째 값
  note?: string; // 카드 하단 각주
}

export default function Kpi4kCard({
  title,
  value,
  unit,
  accent,
  extra,
  note,
}: Props) {
  return (
    <div className="flex flex-col items-center justify-center gap-5 rounded-2xl border border-slate-700/60 bg-[#152238] px-8 py-12 shadow-[0_4px_20px_rgba(0,0,0,0.35)]">
      <div className="text-[30px] font-bold text-slate-100">{title}</div>
      <div className="flex items-baseline gap-3 whitespace-nowrap font-[Bahnschrift,'Segoe_UI',sans-serif] tabular-nums">
        <span
          className="text-[88px] font-bold leading-none"
          style={{ color: accent }}
        >
          {value}
        </span>
        {unit && (
          <span className="text-[32px] font-bold text-slate-300">{unit}</span>
        )}
        {extra && (
          <>
            <span className="mx-1 text-[48px] font-bold text-slate-400">
              /
            </span>
            <span
              className="text-[88px] font-bold leading-none"
              style={{ color: extra.accent }}
            >
              {extra.value}
            </span>
            {extra.unit && (
              <span className="text-[32px] font-bold text-slate-300">
                {extra.unit}
              </span>
            )}
          </>
        )}
      </div>
      {note && <div className="text-[22px] text-slate-500">{note}</div>}
    </div>
  );
}
