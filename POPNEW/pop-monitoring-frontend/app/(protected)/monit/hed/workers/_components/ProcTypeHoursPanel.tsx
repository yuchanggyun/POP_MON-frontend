// app/(protected)/monit/hed/workers/_components/ProcTypeHoursPanel.tsx
import type { ProcTypeHours } from "../_lib/types";

export default function ProcTypeHoursPanel({ byProcType }: { byProcType: ProcTypeHours[] }) {
  const total = Math.round(byProcType.reduce((a, p) => a + p.hours, 0) * 10) / 10;
  return (
    <section className="h-fit rounded-xl border border-slate-700/60 bg-[#152238] p-4">
      <h2 className="mb-3 text-[15px] font-bold text-slate-100">수순공정별 투입 공수 현황</h2>
      <table className="w-full border-collapse text-sm tabular-nums">
        <thead>
          <tr className="border-b border-slate-600 text-[13px] text-slate-400">
            <th className="px-2 py-2 text-left">NO</th>
            <th className="px-2 py-2 text-left">수순공정</th>
            <th className="px-2 py-2 text-right">투입 공수</th>
          </tr>
        </thead>
        <tbody>
          {byProcType.length === 0 && (
            <tr>
              <td colSpan={3} className="px-2 py-8 text-center text-slate-500">
                데이터가 없습니다
              </td>
            </tr>
          )}
          {byProcType.map((p, i) => (
            <tr key={p.procTypeName} className="border-b border-slate-700/40">
              <td className="px-2 py-1.5 text-slate-500">{String(i + 1).padStart(2, "0")}</td>
              <td className="px-2 py-1.5">{p.procTypeName}</td>
              <td className="px-2 py-1.5 text-right">{p.hours.toLocaleString()} Mh</td>
            </tr>
          ))}
          {byProcType.length > 0 && (
            <tr className="font-bold text-slate-100">
              <td className="px-2 py-2" colSpan={2}>
                합계
              </td>
              <td className="px-2 py-2 text-right">{total.toLocaleString()} Mh</td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  );
}
