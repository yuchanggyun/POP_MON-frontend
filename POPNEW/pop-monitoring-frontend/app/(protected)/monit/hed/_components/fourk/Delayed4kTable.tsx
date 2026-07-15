// app/(protected)/monit/hed/_components/fourk/Delayed4kTable.tsx
import type { AtDelayedLotRow } from "../../_lib/atTypes";
import { fmtInt } from "../../_lib/utils";

const progressBadge = (rate: number | null) => {
  if (rate == null) return <span className="text-ink-faint">–</span>;
  const cls =
    rate < 50 ? "bg-red-500 text-white" : "bg-amber-400 text-slate-900";
  return (
    <span
      className={`inline-block min-w-[104px] rounded-lg px-4 py-1.5 text-center text-[26px] font-bold ${cls}`}
    >
      {Math.round(rate)}%
    </span>
  );
};

export default function Delayed4kTable({ rows }: { rows: AtDelayedLotRow[] }) {
  return (
    <div className="flex-1 rounded-2xl border border-line bg-surface p-8">
      <div className="pb-5 text-center text-[34px] font-bold text-ink">
        지연 로트 Worst Top 5
      </div>
      <table className="w-full text-center text-[30px] tabular-nums">
        <thead>
          <tr className="bg-surface-2 text-[26px] font-bold text-ink-muted">
            <th className="rounded-l-lg px-3 py-3">순위</th>
            <th className="px-3 py-3">로트번호</th>
            <th className="px-3 py-3">기종</th>
            <th className="px-3 py-3">계획</th>
            <th className="px-3 py-3">완성</th>
            <th className="px-3 py-3">진척률</th>
            <th className="rounded-r-lg px-3 py-3">지연일</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={7} className="py-16 text-[26px] text-ink-faint">
                계획종료일 경과 미완료 로트가 없습니다
              </td>
            </tr>
          )}
          {rows.map((r, i) => (
            <tr
              key={r.prodPlanSeq}
              className="border-b border-line text-ink"
            >
              <td className="py-4 font-bold">{i + 1}</td>
              <td className="py-4 font-bold text-ink">{r.prodPlanNo}</td>
              <td className="py-4">{r.modelName}</td>
              <td className="py-4">{fmtInt(r.planQty)}</td>
              <td className="py-4">{fmtInt(r.doneQty)}</td>
              <td className="py-4">{progressBadge(r.progressRate)}</td>
              <td className="py-4 font-bold text-red-600">
                {fmtInt(r.delayDays)}일
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="pt-3 text-right text-[22px] text-ink-faint">
        ※ 60일 이상 무활동 로트(fossil)는 제외
      </div>
    </div>
  );
}
