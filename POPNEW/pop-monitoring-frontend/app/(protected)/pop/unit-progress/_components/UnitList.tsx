"use client";
import { barColor, CARD_CLS, CARD_HD_CLS, CARD_TITLE_CLS } from "../_lib/ui";
import type { UnitItem } from "../_lib/api";

interface Props {
  units: UnitItem[];
  selected: number | null;
  loading: boolean;
  onSelect: (prodPlanSeq: number) => void;
}

export default function UnitList({ units, selected, loading, onSelect }: Props) {
  return (
    <div className={`${CARD_CLS} w-[290px] shrink-0 self-start`}>
      <div className={CARD_HD_CLS}>
        <span className={CARD_TITLE_CLS}>호기 리스트</span>
        <span className="ml-auto rounded-full bg-[#eef4ff] px-2 py-0.5 text-[11px] font-bold text-[#2456c7]">
          {units.length}
        </span>
      </div>
      <div className="max-h-[75vh] overflow-y-auto p-2">
        {loading && (
          <div className="p-6 text-center text-[12px] text-[#98a3b3]">조회 중…</div>
        )}
        {!loading && units.length === 0 && (
          <div className="p-6 text-center text-[12px] text-[#98a3b3]">
            해당 월 작업실적 호기가 없습니다.
          </div>
        )}
        {!loading &&
          units.map((u) => (
            <button
              key={u.prodPlanSeq}
              onClick={() => onSelect(u.prodPlanSeq)}
              className={`mb-1.5 block w-full rounded-lg border px-3 py-2 text-left transition ${
                selected === u.prodPlanSeq
                  ? "border-[#3b82f6] bg-[#eef4ff]"
                  : "border-[#eef1f5] bg-white hover:bg-[#f7f9fc]"
              }`}
            >
              <div className="flex items-baseline justify-between">
                <span className="text-[12.5px] font-extrabold text-[#26324a]">
                  <span className="mr-1.5 text-[10px] font-bold text-[#b7c0cd]">
                    {String(u.qno).padStart(2, "0")}
                  </span>
                  {u.modelName || `기종 ${u.modelSeq}`} #{u.serialNo}
                </span>
                <span className="text-[12px] font-extrabold" style={{ color: barColor(u.progressPct) }}>
                  {u.progressPct}%
                </span>
              </div>
              <div className="mt-0.5 text-[10.5px] text-[#98a3b3]">
                {u.prodPlanNo} · 공정 {u.doneProcs}/{u.totalProcs}
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#eef1f5]">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${u.progressPct}%`, backgroundColor: barColor(u.progressPct) }}
                />
              </div>
            </button>
          ))}
      </div>
    </div>
  );
}
