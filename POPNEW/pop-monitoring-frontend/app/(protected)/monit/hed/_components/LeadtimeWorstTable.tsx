// app/(protected)/monit/hed/_components/LeadtimeWorstTable.tsx
import type { LeadtimeWorstRow } from "../_lib/types";
import { fmt1 } from "../_lib/utils";

const rateBadge = (rate: number | null) => {
  if (rate == null) return <span className="text-slate-500">–</span>;
  const cls = rate < 72 ? "bg-red-500 text-white" : "bg-amber-400 text-slate-900";
  return (
    <span
      className={`inline-block min-w-[52px] rounded px-2 py-0.5 text-center text-[13px] font-bold ${cls}`}
    >
      {Math.round(rate)}%
    </span>
  );
};

export default function LeadtimeWorstTable({
  rows,
  stdLabel = "표준 LT",
  emptyText = "당해연도 완성(완성체크) 실적이 없습니다",
}: {
  rows: LeadtimeWorstRow[];
  stdLabel?: string;
  emptyText?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-700/60 bg-[#111c30] p-4">
      <div className="pb-3 text-center text-[15px] font-bold text-slate-100">
        기종별 리드타임 Worst Top 5
      </div>
      <table className="w-full text-center text-[14px] tabular-nums">
        <thead>
          <tr className="bg-[#1b2a44] text-[13px] font-bold text-slate-300">
            <th className="rounded-l px-2 py-2">순위</th>
            <th className="px-2 py-2">기종</th>
            <th className="px-2 py-2">{stdLabel}</th>
            <th className="px-2 py-2">실제 LT</th>
            <th className="rounded-r px-2 py-2">달성률</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={5} className="py-8 text-[13px] text-slate-500">
                {emptyText}
              </td>
            </tr>
          )}
          {rows.map((r, i) => (
            <tr
              key={r.modelSeq}
              className="border-b border-slate-800/60 text-slate-200"
            >
              <td className="py-2.5 font-bold">{i + 1}</td>
              <td className="py-2.5 font-bold text-slate-100">{r.modelName}</td>
              <td className="py-2.5">{fmt1(r.stdLeadDays)}일</td>
              <td className="py-2.5">{fmt1(r.actLeadDays)}일</td>
              <td className="py-2.5">{rateBadge(r.achieveRate)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
