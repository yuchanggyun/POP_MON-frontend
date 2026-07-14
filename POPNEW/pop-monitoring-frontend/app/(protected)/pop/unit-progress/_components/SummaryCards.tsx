"use client";
import { barColor, CARD_CLS, fmtAt, fmtMin, RISK_META } from "../_lib/ui";
import type { UnitDetail } from "../_lib/api";

const TILE_CLS = `${CARD_CLS} flex-1 min-w-[170px] px-3.5 py-3`;
const LABEL_CLS = "text-[10.5px] font-bold text-[#8a93a3]";
const VALUE_CLS = "mt-1 text-[15px] font-extrabold text-[#26324a]";

export default function SummaryCards({ summary: s }: { summary: UnitDetail["summary"] }) {
  const risk = RISK_META[s.risk] ?? RISK_META["판정불가"];
  return (
    <div className="flex flex-wrap gap-3">
      <div className={TILE_CLS}>
        <div className={LABEL_CLS}>차량/호기정보</div>
        <div className={VALUE_CLS}>
          {s.modelName} #{s.serialNo}
        </div>
        <div className="mt-0.5 text-[10.5px] text-[#98a3b3]">{s.prodPlanNo}</div>
      </div>
      <div className={TILE_CLS}>
        <div className={LABEL_CLS}>진행률 (진행공정/전체공정)</div>
        <div className={VALUE_CLS}>
          {s.doneProcs} / {s.totalProcs}
          <span className="ml-2" style={{ color: barColor(s.progressPct) }}>
            {s.progressPct}%
          </span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#eef1f5]">
          <div
            className="h-full rounded-full"
            style={{ width: `${s.progressPct}%`, backgroundColor: barColor(s.progressPct) }}
          />
        </div>
      </div>
      <div className={TILE_CLS}>
        <div className={LABEL_CLS}>출하예정</div>
        <div className={VALUE_CLS}>{s.shipDate ? fmtAt(s.shipDate) : "–"}</div>
        <div className="mt-0.5 text-[10.5px] text-[#98a3b3]">
          잔여 {s.remainDays ?? "–"}일 · 남은표준 {s.remainStdDays}일
        </div>
      </div>
      <div className={TILE_CLS}>
        <div className={LABEL_CLS}>출하 가능성</div>
        <div className="mt-1">
          <span
            className="rounded-full px-2.5 py-1 text-[12.5px] font-extrabold"
            style={{ backgroundColor: risk.bg, color: risk.fg }}
          >
            {s.risk}
          </span>
        </div>
      </div>
      <div className={TILE_CLS}>
        <div className={LABEL_CLS}>투입공수</div>
        <div className={VALUE_CLS}>
          <span className="text-[#2456c7]">표준 {fmtMin(s.stdTotalMin)}</span>
        </div>
        <div className="mt-0.5 text-[13px] font-extrabold text-[#e0592e]">
          투입 {fmtMin(s.workTotalMin)}
        </div>
      </div>
    </div>
  );
}
