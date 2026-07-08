"use client";
import { StockColumn, StockRow } from "../_lib/api";

const TH = "border border-[#c9d6e4] bg-[#e9eff6] px-2 py-1 text-[12px] font-bold whitespace-nowrap";
const TD = "border border-[#e1e8f0] px-2 py-0.5 text-[12px] whitespace-nowrap";
const NUM = `${TD} text-right`;
const fmt = (v: number) => v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function StockGrid({ columns, rows, queried }: { columns: StockColumn[]; rows: StockRow[]; queried: boolean }) {
  if (!queried) return <div className="p-6 text-center text-[12px] text-[#9aa4b0]">조회 조건을 지정하고 [조회]를 누르세요</div>;
  if (rows.length === 0) return <div className="p-6 text-center text-[12px] text-[#9aa4b0]">조회 결과 없음</div>;
  return (
    <div className="max-h-[70vh] overflow-auto">
      <table className="border-collapse">
        <thead className="sticky top-0"><tr>
          <th className={TH}>카테고리</th><th className={TH}>창고구분</th><th className={TH}>창고</th>
          <th className={TH}>품번</th><th className={TH}>품명</th><th className={TH}>규격</th>
          <th className={TH}>단위</th><th className={TH}>이월수량</th><th className={TH}>입고수량</th>
          <th className={TH}>출고수량</th><th className={TH}>재고수량</th>
          <th className={TH}>품목대분류</th><th className={TH}>품목중분류</th><th className={TH}>품목소분류</th>
          <th className={TH}>납기구분</th><th className={TH}>자산분류</th>
          {columns.map((c) => <th key={c.colIdx} className={`${TH} bg-[#fff3d6]`}>{c.inOut} {c.kindName}</th>)}
        </tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.rowIdx} className="hover:bg-[#f3f8ff]">
              <td className={`${TD} text-center font-bold ${r.categoryCode ? "text-[#1e6ad4]" : "text-[#9aa4b0]"}`}>
                {r.categoryCode || "(미지정)"}</td>
              <td className={TD}>{r.whKindName}</td><td className={TD}>{r.whName}</td>
              <td className={TD}>{r.itemNo}</td><td className={TD}>{r.itemName}</td>
              <td className={TD}>{r.spec}</td><td className={`${TD} text-center`}>{r.unitName}</td>
              <td className={NUM}>{fmt(r.prevQty)}</td><td className={NUM}>{fmt(r.inQty)}</td>
              <td className={NUM}>{fmt(r.outQty)}</td>
              <td className={`${NUM} font-bold ${r.stockQty < 0 ? "text-red-600" : ""}`}>{fmt(r.stockQty)}</td>
              <td className={TD}>{r.itemClassLName}</td><td className={TD}>{r.itemClassMName}</td>
              <td className={TD}>{r.itemClassSName}</td>
              <td className={TD}>{r.smPurKindName}</td><td className={TD}>{r.assetName}</td>
              {columns.map((c) => {
                const v = r.cells[String(c.colIdx)];
                return <td key={c.colIdx} className={NUM}>{v != null ? fmt(v) : ""}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="p-1 text-[11px] text-[#6b7684]">{rows.length.toLocaleString()}행</div>
    </div>
  );
}
