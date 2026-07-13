// app/(protected)/monit/hed/workers/_components/WorkerGrid.tsx
"use client";

import { STATUS_BADGE, STATUS_BADGE_DEFAULT } from "../_lib/constants";
import type { WorkerStatusRow } from "../_lib/types";

interface Props {
  rows: WorkerStatusRow[];
  empNames: string[];
  empFilter: string;
  onEmpFilter: (v: string) => void;
  loading: boolean;
}

const fmtDate = (ymd: string): string =>
  ymd.length === 8 ? `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}` : ymd;

export default function WorkerGrid({ rows, empNames, empFilter, onEmpFilter, loading }: Props) {
  return (
    <section className="rounded-xl border border-slate-700/60 bg-[#152238] p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-bold text-slate-100">인원별 일일 작업 현황</h2>
        <label className="flex items-center gap-2 text-xs text-slate-400">
          작업자명
          <select
            value={empFilter}
            onChange={(e) => onEmpFilter(e.target.value)}
            className="h-8 rounded-md border border-slate-600 bg-[#0d1a2e] px-2 text-sm text-slate-100"
          >
            <option value="">전체</option>
            {empNames.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] border-collapse text-sm tabular-nums">
          <thead>
            <tr className="border-b border-slate-600 text-[13px] text-slate-400">
              <th className="px-2 py-2 text-left">NO</th>
              <th className="px-2 py-2 text-left">생산일자</th>
              <th className="px-2 py-2 text-left">작업자명</th>
              <th className="px-2 py-2 text-left">호기</th>
              <th className="px-2 py-2 text-left">수순공정</th>
              <th className="px-2 py-2 text-left">실적공정</th>
              <th className="px-2 py-2 text-right">Input시간</th>
              <th className="px-2 py-2 text-right">Output시간</th>
              <th className="px-2 py-2 text-right">작업시간</th>
              <th className="px-2 py-2 text-center">작업상태</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={10} className="px-2 py-8 text-center text-slate-500">
                  {loading ? "조회 중…" : "데이터가 없습니다"}
                </td>
              </tr>
            )}
            {rows.map((r, i) => (
              <tr
                key={`${r.workingDate}-${r.empSeq}-${i}`}
                className="border-b border-slate-700/40 hover:bg-slate-700/20"
              >
                <td className="px-2 py-1.5 text-slate-500">{String(i + 1).padStart(2, "0")}</td>
                <td className="px-2 py-1.5">{fmtDate(r.workingDate)}</td>
                <td className="px-2 py-1.5">{r.empName}</td>
                <td className="px-2 py-1.5">{r.serialNo ? `#${r.serialNo}` : ""}</td>
                <td className="px-2 py-1.5">{r.procTypeName}</td>
                <td className="px-2 py-1.5">{r.procName}</td>
                <td className="px-2 py-1.5 text-right">{r.hourFr}</td>
                <td className="px-2 py-1.5 text-right">{r.hourTo}</td>
                <td className="px-2 py-1.5 text-right">{r.totalHour}</td>
                <td className="px-2 py-1.5 text-center">
                  <span
                    className={`inline-block rounded-full border px-2 py-0.5 text-xs ${
                      STATUS_BADGE[r.workStatus] ?? STATUS_BADGE_DEFAULT
                    }`}
                  >
                    {r.workStatusName}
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
