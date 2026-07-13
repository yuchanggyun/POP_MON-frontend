import type { AtDelayedLotRow } from "../_lib/atTypes";
import { fmtInt } from "../_lib/utils";

const progressBadge = (rate: number | null) => {
  if (rate == null) return <span className="text-slate-500">–</span>;
  const cls =
    rate < 50 ? "bg-red-500 text-white" : "bg-amber-400 text-slate-900";
  return (
    <span
      className={`inline-block min-w-[52px] rounded px-2 py-0.5 text-center text-[13px] font-bold ${cls}`}
    >
      {Math.round(rate)}%
    </span>
  );
};

export default function DelayedLotsTable({
  rows,
}: {
  rows: AtDelayedLotRow[];
}) {
  return (
    <div className="rounded-xl border border-slate-700/60 bg-[#111c30] p-4">
      <div className="pb-3 text-center text-[15px] font-bold text-slate-100">
        지연 로트 Worst Top 5
      </div>
      <table className="w-full text-center text-[14px] tabular-nums">
        <thead>
          <tr className="bg-[#1b2a44] text-[13px] font-bold text-slate-300">
            <th className="rounded-l px-2 py-2">순위</th>
            <th className="px-2 py-2">로트번호</th>
            <th className="px-2 py-2">기종</th>
            <th className="px-2 py-2">계획</th>
            <th className="px-2 py-2">완성</th>
            <th className="px-2 py-2">진척률</th>
            <th className="rounded-r px-2 py-2">지연일</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={7} className="py-8 text-[13px] text-slate-500">
                계획종료일 경과 미완료 로트가 없습니다
              </td>
            </tr>
          )}
          {rows.map((r, i) => (
            <tr
              key={r.prodPlanSeq}
              className="border-b border-slate-800/60 text-slate-200"
            >
              <td className="py-2.5 font-bold">{i + 1}</td>
              <td className="py-2.5 font-bold text-slate-100">
                {r.prodPlanNo}
              </td>
              <td className="py-2.5">{r.modelName}</td>
              <td className="py-2.5">{fmtInt(r.planQty)}</td>
              <td className="py-2.5">{fmtInt(r.doneQty)}</td>
              <td className="py-2.5">{progressBadge(r.progressRate)}</td>
              <td className="py-2.5 font-bold text-red-400">
                {fmtInt(r.delayDays)}일
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="pt-2 text-right text-[11px] text-slate-500">
        ※ 60일 이상 무활동 로트(fossil)는 제외
      </div>
    </div>
  );
}
