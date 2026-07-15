// app/(protected)/monit/hed/_components/fourk/ErrorType4kTable.tsx
import type { ProcErrorTypeRow } from "../../_lib/types";
import { fmtInt } from "../../_lib/utils";

const ratioBadge = (ratio: number | null) => {
  if (ratio == null) return <span className="text-ink-faint">–</span>;
  if (ratio >= 30)
    return (
      <span className="inline-block min-w-[104px] rounded-lg bg-red-500 px-4 py-1.5 text-center text-[26px] font-bold text-white">
        {Math.round(ratio)}%
      </span>
    );
  if (ratio >= 15)
    return (
      <span className="inline-block min-w-[104px] rounded-lg bg-amber-400 px-4 py-1.5 text-center text-[26px] font-bold text-slate-900">
        {Math.round(ratio)}%
      </span>
    );
  return (
    <span className="text-[26px] font-bold text-ink">
      {Math.round(ratio)}%
    </span>
  );
};

export default function ErrorType4kTable({
  rows,
}: {
  rows: ProcErrorTypeRow[];
}) {
  return (
    <div className="flex-1 rounded-2xl border border-line bg-surface p-8">
      <div className="pb-5 text-center text-[34px] font-bold text-ink">
        공정별 이상발생 유형 Worst Top 5
      </div>
      <table className="w-full text-center text-[30px] tabular-nums">
        <thead>
          <tr className="bg-surface-2 text-[26px] font-bold text-ink-muted">
            <th className="rounded-l-lg px-3 py-3">유형</th>
            <th className="px-3 py-3">건수</th>
            <th className="px-3 py-3">손실시간</th>
            <th className="rounded-r-lg px-3 py-3">비율</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={4} className="py-16 text-[26px] text-ink-faint">
                당해연도 공정이상이 없습니다
              </td>
            </tr>
          )}
          {rows.map((r, i) => (
            <tr
              key={r.stopType}
              className="border-b border-line text-ink"
            >
              <td className="py-4 font-bold text-ink">{r.typeName}</td>
              <td className="py-4">{fmtInt(r.cnt)}</td>
              <td
                className={`py-4 font-bold ${
                  i === 0
                    ? "text-red-600"
                    : i <= 2
                      ? "text-amber-600"
                      : "text-ink"
                }`}
              >
                {fmtInt(r.lossHours)}h
              </td>
              <td className="py-4">{ratioBadge(r.ratio)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="pt-3 text-right text-[22px] text-ink-faint">
        손실시간: 미종결 이상은 현재 시각까지 누적
      </div>
    </div>
  );
}
