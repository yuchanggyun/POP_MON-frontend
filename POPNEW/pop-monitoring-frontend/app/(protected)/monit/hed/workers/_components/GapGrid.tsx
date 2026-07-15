// app/(protected)/monit/hed/workers/_components/GapGrid.tsx
"use client";

import { DORMANT_BADGE, GAP_BADGE, GAP_STATUS_LABEL } from "../_lib/constants";
import type { TimeGapRow } from "../_lib/gapTypes";

interface Props {
  rows: TimeGapRow[];
  title: string;
  emptyText: string;
  loading: boolean;
  dormant?: boolean;
}

const fmtGap = (min: number): string => {
  if (min <= 0) return "-";
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h}:${String(m).padStart(2, "0")}`;
};

export default function GapGrid({ rows, title, emptyText, loading, dormant = false }: Props) {
  return (
    <section className="rounded-xl border border-line bg-surface p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-bold text-ink">{title}</h2>
        <span className="text-xs text-ink-muted">{rows.length}명</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-sm tabular-nums">
          <thead>
            <tr className="border-b border-line-strong text-[13px] text-ink-muted">
              <th className="px-2 py-2 text-left">NO</th>
              <th className="px-2 py-2 text-left">작업자명</th>
              <th className="px-2 py-2 text-left">부서</th>
              <th className="px-2 py-2 text-right">실적시간</th>
              <th className="px-2 py-2 text-right">기준</th>
              <th className="px-2 py-2 text-right">부족분</th>
              <th className="px-2 py-2 text-center">상태</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-2 py-8 text-center text-ink-faint">
                  {loading ? "조회 중…" : emptyText}
                </td>
              </tr>
            )}
            {rows.map((r, i) => (
              <tr key={r.empSeq} className="border-b border-line hover:bg-surface-2">
                <td className="px-2 py-1.5 text-ink-faint">{String(i + 1).padStart(2, "0")}</td>
                <td className="px-2 py-1.5">{r.empName}</td>
                <td className="px-2 py-1.5 text-ink-muted">{r.deptName}</td>
                <td className="px-2 py-1.5 text-right">{r.minutesText}</td>
                <td className="px-2 py-1.5 text-right text-ink-faint">8:30</td>
                <td
                  className={`px-2 py-1.5 text-right font-bold ${
                    r.gapMinutes > 0 && !dormant ? "text-rose-600" : "text-ink-faint"
                  }`}
                >
                  {fmtGap(r.gapMinutes)}
                </td>
                <td className="px-2 py-1.5 text-center">
                  <span
                    className={`inline-block rounded-full border px-2 py-0.5 text-xs ${
                      dormant ? DORMANT_BADGE : GAP_BADGE[r.status]
                    }`}
                  >
                    {dormant ? "장기미사용" : GAP_STATUS_LABEL[r.status]}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
