// app/(protected)/monit/hed/_components/fourk/AtLotStatus4kCard.tsx
// 로트 현황 3분해 카드 4K판 (Kpi4kCard 프레임과 동일 스타일)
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
  <div className="flex flex-col items-center gap-2">
    <span
      className="text-[64px] font-bold leading-none tabular-nums"
      style={{ color: accent }}
    >
      {value}
    </span>
    <span className="text-[24px] font-semibold text-ink-muted">{label}</span>
  </div>
);

export default function AtLotStatus4kCard({ done, active, waiting }: Props) {
  return (
    <div className="flex flex-col items-center justify-center gap-5 rounded-2xl border border-line bg-surface px-8 py-12 shadow-sm">
      <div className="text-[30px] font-bold text-ink">
        로트 현황 (완료/진행/대기)
      </div>
      <div className="flex items-center gap-9 font-[Bahnschrift,'Segoe_UI',sans-serif]">
        <Cell label="완료" value={fmt(done)} accent="#059669" />
        <span className="text-[44px] font-bold text-ink-faint">/</span>
        <Cell label="진행" value={fmt(active)} accent="#0284c7" />
        <span className="text-[44px] font-bold text-ink-faint">/</span>
        <Cell label="대기" value={fmt(waiting)} accent="#64748b" />
      </div>
    </div>
  );
}
