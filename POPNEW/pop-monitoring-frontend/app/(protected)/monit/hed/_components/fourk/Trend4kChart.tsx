// app/(protected)/monit/hed/_components/fourk/Trend4kChart.tsx
// 4K 대형 추이 차트 — 월별 수치 라벨 상시 표시 + Y축 눈금 수치
import type { TrendPoint } from "../../_lib/types";

interface Props {
  data: TrendPoint[];
  year: number;
  metricLabel: string;
  title: string;
}

const W = 2280;
const H = 1310;
const PAD = { l: 120, r: 70, t: 110, b: 100 };
const CUR = "#16a34a"; // 올해(초록) — 라이트 대비용 -600
const PREV = "#ea580c"; // 전년(주황) — 라이트 대비용 -600

export default function Trend4kChart({ data, year, metricLabel, title }: Props) {
  const innerW = W - PAD.l - PAD.r;
  const innerH = H - PAD.t - PAD.b;
  const maxV = Math.max(1, ...data.map((d) => Math.max(d.current, d.previous)));
  const x = (i: number) => PAD.l + (innerW * i) / 11;
  const y = (v: number) => PAD.t + innerH - (innerH * v) / maxV;
  const path = (pick: (d: TrendPoint) => number) =>
    data
      .map(
        (d, i) =>
          `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(pick(d)).toFixed(1)}`,
      )
      .join(" ");
  const ticks = [0.25, 0.5, 0.75, 1].map((r) => ({
    ty: PAD.t + innerH * (1 - r),
    v: Math.round(maxV * r),
  }));

  return (
    <div className="flex h-full flex-col rounded-2xl border border-line bg-surface p-8">
      <div className="mb-2 flex items-center justify-between px-2">
        <span className="text-[26px] font-semibold text-ink-muted">
          {metricLabel}
        </span>
        <span className="text-[34px] font-bold text-ink">{title}</span>
        <div className="flex items-center gap-8 text-[24px] font-semibold">
          <span className="flex items-center gap-3 text-ink-muted">
            <span className="h-[6px] w-12 rounded" style={{ background: PREV }} />
            전년도({year - 1}년)
          </span>
          <span className="flex items-center gap-3 text-ink-muted">
            <span className="h-[6px] w-12 rounded" style={{ background: CUR }} />
            올해({year}년)
          </span>
        </div>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full flex-1"
        role="img"
        aria-label={title}
      >
        {ticks.map((t) => (
          <g key={t.ty}>
            <line
              x1={PAD.l}
              x2={W - PAD.r}
              y1={t.ty}
              y2={t.ty}
              stroke="#e2e8f0"
              strokeWidth="2"
            />
            <text
              x={PAD.l - 18}
              y={t.ty + 9}
              textAnchor="end"
              fontSize="26"
              fill="#64748b"
            >
              {t.v.toLocaleString("ko-KR")}
            </text>
          </g>
        ))}
        <line
          x1={PAD.l}
          x2={W - PAD.r}
          y1={PAD.t + innerH}
          y2={PAD.t + innerH}
          stroke="#cbd5e1"
          strokeWidth="3"
        />
        <path d={path((d) => d.previous)} fill="none" stroke={PREV} strokeWidth="5" />
        <path d={path((d) => d.current)} fill="none" stroke={CUR} strokeWidth="6" />
        {data.map((d, i) => (
          <g key={d.month}>
            <circle cx={x(i)} cy={y(d.previous)} r="9" fill={PREV} />
            {d.previous > 0 && (
              <text
                x={x(i)}
                y={y(d.previous) + 46}
                textAnchor="middle"
                fontSize="26"
                fontWeight="600"
                fill={PREV}
              >
                {d.previous.toLocaleString("ko-KR")}
              </text>
            )}
            <circle
              cx={x(i)}
              cy={y(d.current)}
              r="10"
              fill={CUR}
              stroke="#ffffff"
              strokeWidth="3"
            />
            {d.current > 0 && (
              <text
                x={x(i)}
                y={y(d.current) - 24}
                textAnchor="middle"
                fontSize="28"
                fontWeight="700"
                fill={CUR}
              >
                {d.current.toLocaleString("ko-KR")}
              </text>
            )}
          </g>
        ))}
        {data.map((d, i) => (
          <text
            key={`x-${d.month}`}
            x={x(i)}
            y={H - 30}
            textAnchor="middle"
            fontSize="28"
            fontWeight="600"
            fill="#475569"
          >
            {d.month}월
          </text>
        ))}
      </svg>
    </div>
  );
}
