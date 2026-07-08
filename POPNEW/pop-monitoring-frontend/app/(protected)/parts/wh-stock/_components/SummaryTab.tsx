"use client";
import { StockSummaryRow } from "../_lib/api";

const TH = "border border-[#c9d6e4] bg-[#fff3d6] px-3 py-1.5 text-[12px] font-bold";
const TD = "border border-[#e1e8f0] px-3 py-1 text-[12px] text-right";
const fmt = (v: number) => v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function SummaryTab({ summary, queried }: { summary: StockSummaryRow[]; queried: boolean }) {
  if (!queried) return <div className="p-6 text-center text-[12px] text-[#9aa4b0]">조회 후 표시됩니다</div>;
  const tot = summary.reduce((a, s) => ({
    itemCount: a.itemCount + s.itemCount, prevQty: a.prevQty + s.prevQty, inQty: a.inQty + s.inQty,
    outQty: a.outQty + s.outQty, stockQty: a.stockQty + s.stockQty,
  }), { itemCount: 0, prevQty: 0, inQty: 0, outQty: 0, stockQty: 0 });
  return (
    <div className="p-2">
      <table className="border-collapse">
        <thead><tr>
          <th className={TH}>카테고리</th><th className={TH}>품목수</th><th className={TH}>이월수량</th>
          <th className={TH}>입고수량</th><th className={TH}>출고수량</th><th className={TH}>재고수량</th>
        </tr></thead>
        <tbody>
          {summary.map((s) => (
            <tr key={`${s.categorySeq}-${s.categoryCode}`}>
              <td className={`${TD} text-center font-bold ${s.categorySeq === 0 ? "text-[#9aa4b0]" : "text-[#1e6ad4]"}`}>{s.categoryCode}</td>
              <td className={TD}>{s.itemCount.toLocaleString()}</td>
              <td className={TD}>{fmt(s.prevQty)}</td><td className={TD}>{fmt(s.inQty)}</td>
              <td className={TD}>{fmt(s.outQty)}</td><td className={TD}>{fmt(s.stockQty)}</td>
            </tr>
          ))}
          <tr className="bg-[#f3f6fa] font-bold">
            <td className={`${TD} text-center`}>합계</td>
            <td className={TD}>{tot.itemCount.toLocaleString()}</td>
            <td className={TD}>{fmt(tot.prevQty)}</td><td className={TD}>{fmt(tot.inQty)}</td>
            <td className={TD}>{fmt(tot.outQty)}</td><td className={TD}>{fmt(tot.stockQty)}</td>
          </tr>
        </tbody>
      </table>
      <div className="mt-2 text-[11px] text-[#6b7684]">
        ※ 수량 합계는 품목 단위가 혼재된 합산입니다. 카테고리 필터와 무관하게 현재 조회조건 전체 기준입니다.
      </div>
    </div>
  );
}
