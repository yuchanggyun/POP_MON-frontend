// app/(protected)/pop/proc-flow-manage/_components/PlanGrid.tsx
// 생산계획(SS1) — 행 클릭으로 실적입력 조회. A안: 완료율 미니 바 + 선택행 accent.

"use client";

import type { PlanRow } from "../_lib/api";
import { nstr } from "../_lib/api";
import { barColor, parseRate } from "../_lib/ui";

const TH =
  "sticky top-0 z-10 bg-[#fafbfd] px-2.5 py-2 text-left text-[11.5px] font-bold text-[#6b7a90] border-b border-[#eef1f5]";
const TD = "border-b border-[#f4f6f9] px-2.5 py-2 text-[12.5px] text-[#33415c]";

export function PlanGrid({
  rows,
  selectedProdPlanNo,
  onSelect,
  isLoading,
}: {
  rows: PlanRow[];
  selectedProdPlanNo: string | null;
  onSelect: (row: PlanRow) => void;
  isLoading: boolean;
}) {
  return (
    <table className="w-full border-collapse whitespace-nowrap">
      <thead>
        <tr>
          <th className={TH} style={{ minWidth: 144 }}>생산계획번호</th>
          <th className={TH} style={{ minWidth: 84 }}>기종</th>
          <th className={TH} style={{ minWidth: 48, textAlign: "center" }}>호기</th>
          <th className={TH} style={{ minWidth: 150 }}>수요부(국가)</th>
          <th className={TH} style={{ minWidth: 100 }}>완료율</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const selected = r.ProdPlanNo === selectedProdPlanNo;
          const rate = parseRate(r.CompleteRate);
          const barCol = barColor(rate.pct);
          const hasRate = nstr(r.CompleteRate) !== "";
          return (
            <tr
              key={`${r.ProdPlanSeq}-${nstr(r.SerialNo)}`}
              onClick={() => onSelect(r)}
              className="cursor-pointer hover:bg-[#f5f9ff]"
              style={
                selected
                  ? { backgroundColor: "#eff5ff", boxShadow: "inset 3px 0 0 #2a63d6" }
                  : undefined
              }
            >
              <td className={`${TD} font-bold text-[#26324a]`}>{r.ProdPlanNo}</td>
              <td className={TD}>{nstr(r.ModelName)}</td>
              <td className={`${TD} text-center`}>{nstr(r.SerialNo)}</td>
              <td className={TD}>{nstr(r.SalesArea)}</td>
              <td className={TD}>
                {hasRate ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-[6px] w-[44px] overflow-hidden rounded-full bg-[#eef1f6]">
                      <i className="block h-full rounded-full" style={{ width: `${rate.pct}%`, backgroundColor: barCol }} />
                    </span>
                    <span className="text-[12px] font-extrabold" style={{ color: barCol }}>
                      {rate.pct}%
                    </span>
                  </span>
                ) : (
                  <span className="text-[#b7c0cd]">-</span>
                )}
              </td>
            </tr>
          );
        })}
        {!isLoading && rows.length === 0 ? (
          <tr>
            <td colSpan={5} className="p-3 text-center text-[12px] text-[#5c6675]">
              데이터 없음
            </td>
          </tr>
        ) : null}
      </tbody>
    </table>
  );
}
