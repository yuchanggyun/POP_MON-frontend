"use client";
import { fmtAt, fmtMin, STATUS_META } from "../_lib/ui";
import type { ProcCard as ProcCardT } from "../_lib/api";

const ROW_CLS = "flex justify-between gap-2 text-[10.5px] text-[#5b6577]";

export default function ProcCard({ proc }: { proc: ProcCardT }) {
  const meta = STATUS_META[proc.status];
  // 제목 = 세부공정(procName). 공정흐름유형(procTypeName)이 다르면 위에 맥락으로 표기.
  const title = proc.procName || proc.procTypeName;
  const showFlow =
    proc.procTypeName && proc.procTypeName !== proc.procName;
  return (
    <div className="w-[210px] shrink-0 rounded-lg border border-[#e9edf3] bg-white p-2.5 shadow-[0_1px_4px_rgba(20,40,80,0.05)]">
      {showFlow && (
        <div className="truncate text-center text-[9.5px] font-bold text-[#9aa6b8]">
          {proc.procTypeName}
        </div>
      )}
      <div className="mb-1.5 truncate text-center text-[11px] font-extrabold text-[#2456c7]">
        {title}
      </div>
      <div className="space-y-0.5">
        <div className={ROW_CLS}>
          <span>투입시각</span>
          <span className="font-bold">{fmtAt(proc.inputAt)}</span>
        </div>
        <div className={ROW_CLS}>
          <span>산출시각</span>
          <span className="font-bold">{fmtAt(proc.outputAt)}</span>
        </div>
        <div className={ROW_CLS}>
          <span>표준시간</span>
          <span className="font-bold">{fmtMin(proc.stdMin)}</span>
        </div>
        <div className={ROW_CLS}>
          <span>작업시간</span>
          <span className="font-bold">{fmtMin(proc.workMin)}</span>
        </div>
        <div className={ROW_CLS}>
          <span>달성률</span>
          <span className="font-extrabold text-[#1f8a3b]">
            {proc.achievementPct != null ? `${proc.achievementPct}%` : "–"}
          </span>
        </div>
      </div>
      <div
        className="mt-2 rounded py-1 text-center text-[10.5px] font-extrabold"
        style={{ backgroundColor: meta.bg, color: meta.fg }}
      >
        {meta.label}
      </div>
    </div>
  );
}
