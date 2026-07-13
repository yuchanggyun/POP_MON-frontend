// app/(protected)/monit/hed/_components/KpiCard.tsx
interface Props {
  title: string;
  value: string;
  unit?: string;
  accent: string; // 값 색 (목업 매핑)
  extra?: { value: string; unit?: string; accent: string } | null; // "145대 / 52%" 두번째 값
  note?: string; // 카드 하단 각주 (예: 공정 완료율 기준)
}

export default function KpiCard({
  title,
  value,
  unit,
  accent,
  extra,
  note,
}: Props) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-slate-700/60 bg-[#152238] px-4 py-5 shadow-[0_2px_10px_rgba(0,0,0,0.35)]">
      <div className="text-[15px] font-bold text-slate-100">{title}</div>
      <div className="flex items-baseline gap-1.5 whitespace-nowrap font-[Bahnschrift,'Segoe_UI',sans-serif] tabular-nums">
        <span
          className="text-[34px] font-bold leading-none"
          style={{ color: accent }}
        >
          {value}
        </span>
        {unit && (
          <span className="text-[15px] font-bold text-slate-300">{unit}</span>
        )}
        {extra && (
          <>
            <span className="mx-0.5 text-[22px] font-bold text-slate-400">
              /
            </span>
            <span
              className="text-[34px] font-bold leading-none"
              style={{ color: extra.accent }}
            >
              {extra.value}
            </span>
            {extra.unit && (
              <span className="text-[15px] font-bold text-slate-300">
                {extra.unit}
              </span>
            )}
          </>
        )}
      </div>
      {note && <div className="text-[11px] text-slate-500">{note}</div>}
    </div>
  );
}
