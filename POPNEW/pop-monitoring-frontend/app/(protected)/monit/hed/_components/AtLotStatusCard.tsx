// 로트 현황 3분해 카드 (KpiCard 프레임과 동일 스타일)
interface Props {
  done: number | null | undefined;
  active: number | null | undefined;
  waiting: number | null | undefined;
}

const fmt = (n: number | null | undefined): string =>
  n == null ? "–" : n.toLocaleString("ko-KR");

const Cell = ({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent: string;
}) => (
  <div className="flex flex-col items-center gap-1">
    <span
      className="text-[26px] font-bold leading-none tabular-nums"
      style={{ color: accent }}
    >
      {value}
    </span>
    <span className="text-[12px] font-semibold text-slate-400">{label}</span>
  </div>
);

export default function AtLotStatusCard({ done, active, waiting }: Props) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-slate-700/60 bg-[#152238] px-4 py-5 shadow-[0_2px_10px_rgba(0,0,0,0.35)]">
      <div className="text-[15px] font-bold text-slate-100">
        로트 현황 (완료/진행/대기)
      </div>
      <div className="flex items-center gap-5 font-[Bahnschrift,'Segoe_UI',sans-serif]">
        <Cell label="완료" value={fmt(done)} accent="#4ade80" />
        <span className="text-[22px] font-bold text-slate-600">/</span>
        <Cell label="진행" value={fmt(active)} accent="#38bdf8" />
        <span className="text-[22px] font-bold text-slate-600">/</span>
        <Cell label="대기" value={fmt(waiting)} accent="#94a3b8" />
      </div>
    </div>
  );
}
