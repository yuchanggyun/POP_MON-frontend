// app/(protected)/pop/proc-flow-manage/_components/PlanGrid.tsx
// 생산계획(SS1) — 행 클릭으로 실적입력(SS2) 조회 대상 선택.
// Lua 규칙: CompleteRate '100.00%' 행 배경 #DBEEF3 (스펙 §1.5-A).

"use client";

import type { PlanRow } from "../_lib/api";
import { nstr } from "../_lib/api";

const TH =
  "sticky top-0 z-10 border border-[#aab4c0] bg-[#dce7f3] px-1.5 py-1 text-center text-[12px] font-bold text-[#1b2430]";
const TD = "border border-[#c3c9d1] px-1.5 py-0.5 text-[12px]";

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
          <th className={TH} style={{ minWidth: 130 }}>생산계획번호</th>
          <th className={TH} style={{ minWidth: 90 }}>기종</th>
          <th className={TH} style={{ minWidth: 50 }}>호기</th>
          <th className={TH} style={{ minWidth: 130 }}>수요부(국가)</th>
          <th className={TH} style={{ minWidth: 60 }}>완료율</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const done = nstr(r.CompleteRate) === "100.00%";
          const selected = r.ProdPlanNo === selectedProdPlanNo;
          return (
            <tr
              key={`${r.ProdPlanSeq}-${nstr(r.SerialNo)}`}
              onClick={() => onSelect(r)}
              className={`cursor-pointer hover:bg-[#eaf3fb] ${selected ? "outline outline-2 -outline-offset-2 outline-[#2e6da4]" : ""}`}
              style={{ backgroundColor: done ? "#DBEEF3" : "#FFFFFF" }}
            >
              <td className={`${TD} text-left`}>{r.ProdPlanNo}</td>
              <td className={`${TD} text-left`}>{nstr(r.ModelName)}</td>
              <td className={`${TD} text-center`}>{nstr(r.SerialNo)}</td>
              <td className={`${TD} text-left`}>{nstr(r.SalesArea)}</td>
              <td className={`${TD} text-right`}>{nstr(r.CompleteRate) || "-"}</td>
            </tr>
          );
        })}
        {!isLoading && rows.length === 0 ? (
          <tr>
            <td colSpan={5} className="p-3 text-center text-[12px] text-[#8a93a0]">
              데이터 없음
            </td>
          </tr>
        ) : null}
      </tbody>
    </table>
  );
}
