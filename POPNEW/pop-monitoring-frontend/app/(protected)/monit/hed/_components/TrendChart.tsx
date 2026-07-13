// app/(protected)/monit/hed/_components/TrendChart.tsx
import type { TrendPoint } from "../_lib/types";

interface Props {
  data: TrendPoint[];
  year: number;
  metricLabel?: string; // y축 라벨 (기본: 출고대수)
  title?: string; // 차트 제목 (기본: 전년 대비 월별 출고현황 추이)
}

const W = 1080;
const H = 258;
const PAD = { l: 46, r: 20, t: 28, b: 32 }; // t: 수량 라벨 헤드룸
const CUR = "#22c55e"; // 올해(초록) — 목업
const PREV = "#f97316"; // 전년(주황) — 목업

export default function TrendChart({
  data,
  year,
  metricLabel = "출고대수",
  title = "전년 대비 월별 출고현황 추이",
}: Props) {
  const innerW = W - PAD.l - PAD.r;
  const innerH = H - PAD.t - PAD.b;
  const maxV = Math.max(1, ...data.map((d) => Math.max(d.current, d.previous)));
  const x = (i: number) => PAD.l + (innerW * i) / 11;
  const y = (v: number) => PAD.t + innerH - (innerH * v) / maxV;
  const path = (pick: (d: TrendPoint) => number) =>
    data
      .map(
        (d, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(pick(d)).toFixed(1)}`,
      )
      .join(" ");
  const gridYs = [0.25, 0.5, 0.75, 1].map((r) => PAD.t + innerH * (1 - r));

  return (
    <div className="rounded-xl border border-slate-700/60 bg-[#111c30] p-4">
      <div className="mb-1 flex items-center justify-between px-2">
        <span className="text-[13px] font-semibold text-slate-400">
          {metricLabel}
        </span>
        <span className="text-[15px] font-bold text-slate-100">
          {title}
        </span>
        <div className="flex items-center gap-4 text-[12px] font-semibold">
          <span className="flex items-center gap-1.5 text-slate-300">
            <span className="h-[3px] w-6 rounded" style={{ background: PREV }} />
            전년도({year - 1}년)
          </span>
          <span className="flex items-center gap-1.5 text-slate-300">
            <span className="h-[3px] w-6 rounded" style={{ background: CUR }} />
            올해({year}년)
          </span>
        </div>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label={title}
      >
        {gridYs.map((gy, i) => (
          <line
            key={i}
            x1={PAD.l}
            x2={W - PAD.r}
            y1={gy}
            y2={gy}
            stroke="#1e2c46"
            strokeWidth={1}
          />
        ))}
        <line
          x1={PAD.l}
          x2={PAD.l}
          y1={PAD.t}
          y2={H - PAD.b}
          stroke="#38506e"
          strokeWidth={2}
        />
        <line
          x1={PAD.l}
          x2={W - PAD.r}
          y1={H - PAD.b}
          y2={H - PAD.b}
          stroke="#38506e"
          strokeWidth={2}
        />
        <path d={path((d) => d.previous)} fill="none" stroke={PREV} strokeWidth={2.5} />
        <path d={path((d) => d.current)} fill="none" stroke={CUR} strokeWidth={2.5} />
        {data.map((d, i) => {
          // 수량 라벨: 올해=점 위, 전년=점 아래(바닥 근처면 위로 뒤집어 월 라벨과 충돌 방지)
          const prevLabelY =
            y(d.previous) > H - PAD.b - 26 ? y(d.previous) - 11 : y(d.previous) + 21;
          return (
            <g key={d.month}>
              <circle
                cx={x(i)}
                cy={y(d.previous)}
                r={5.5}
                fill={PREV}
                stroke="#0d1626"
                strokeWidth={1.5}
              />
              <circle
                cx={x(i)}
                cy={y(d.current)}
                r={5.5}
                fill={CUR}
                stroke="#0d1626"
                strokeWidth={1.5}
              />
              {d.previous > 0 && (
                <text
                  x={x(i)}
                  y={prevLabelY}
                  textAnchor="middle"
                  fontSize={12}
                  fontWeight={700}
                  fill="#fdba74"
                >
                  {d.previous}
                </text>
              )}
              {d.current > 0 && (
                <text
                  x={x(i)}
                  y={y(d.current) - 11}
                  textAnchor="middle"
                  fontSize={12}
                  fontWeight={700}
                  fill="#86efac"
                >
                  {d.current}
                </text>
              )}
              <text
                x={x(i)}
                y={H - 10}
                textAnchor="middle"
                fontSize={13}
                fontWeight={600}
                fill="#cbd5e1"
              >
                {d.month}월
              </text>
            </g>
          );
        })}
        {/* 라벨 dedupe: maxV가 작으면 0.5/1 지점 반올림값이 겹침 */}
        {[0.5, 1]
          .map((r) => ({ r, label: Math.round(maxV * r) }))
          .filter((t, i, arr) => arr.findIndex((u) => u.label === t.label) === i)
          .map((t) => (
            <text
              key={t.r}
              x={PAD.l - 8}
              y={PAD.t + innerH * (1 - t.r) + 4}
              textAnchor="end"
              fontSize={11}
              fill="#64748b"
            >
              {t.label}
            </text>
          ))}
      </svg>
    </div>
  );
}
