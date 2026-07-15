// app/(protected)/monit/hed/_components/ErrorTypeTable.tsx
import type { ProcErrorTypeRow } from "../_lib/types";
import { fmtInt } from "../_lib/utils";

const ratioBadge = (ratio: number | null) => {
  if (ratio == null) return <span className="text-ink-faint">–</span>;
  if (ratio >= 30)
    return (
      <span className="inline-block min-w-[52px] rounded bg-red-500 px-2 py-0.5 text-center text-[13px] font-bold text-white">
        {Math.round(ratio)}%
      </span>
    );
  if (ratio >= 15)
    return (
      <span className="inline-block min-w-[52px] rounded bg-amber-400 px-2 py-0.5 text-center text-[13px] font-bold text-slate-900">
        {Math.round(ratio)}%
      </span>
    );
  return (
    <span className="text-[13px] font-bold text-ink">
      {Math.round(ratio)}%
    </span>
  );
};

export default function ErrorTypeTable({
  rows,
}: {
  rows: ProcErrorTypeRow[];
}) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4 shadow-sm">
      <div className="pb-3 text-center text-[15px] font-bold text-ink">
        공정별 이상발생 유형 Worst Top 5
      </div>
      <table className="w-full text-center text-[14px] tabular-nums">
        <thead>
          <tr className="bg-surface-2 text-[13px] font-bold text-ink-muted">
            <th className="rounded-l px-2 py-2">유형</th>
            <th className="px-2 py-2">건수</th>
            <th className="px-2 py-2">손실시간</th>
            <th className="rounded-r px-2 py-2">비율</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={4} className="py-8 text-[13px] text-ink-faint">
                당해연도 공정이상이 없습니다
              </td>
            </tr>
          )}
          {rows.map((r, i) => (
            <tr
              key={r.stopType}
              className="border-b border-line text-ink"
            >
              <td className="py-2.5 font-bold text-ink">{r.typeName}</td>
              <td className="py-2.5">{fmtInt(r.cnt)}</td>
              <td
                className={`py-2.5 font-bold ${
                  i === 0
                    ? "text-red-600"
                    : i <= 2
                      ? "text-amber-600"
                      : "text-ink"
                }`}
              >
                {fmtInt(r.lossHours)}h
              </td>
              <td className="py-2.5">{ratioBadge(r.ratio)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="pt-2 text-right text-[11px] text-ink-faint">
        손실시간: 미종결 이상은 현재 시각까지 누적
      </div>
    </div>
  );
}
