// app/(protected)/pop/mm-out-req-item-status/_components/RowsGrid.tsx
// 원화면 2003412 그리드 — SP 반환 15컬럼 그대로.
import type { Row } from "../_lib/api";

type Align = "left" | "right";

const COLUMNS: { key: keyof Row & string; caption: string; align: Align }[] = [
  { key: "workOrderNo", caption: "작업지시번호", align: "left" },
  { key: "prodPlanNo", caption: "생산계획번호", align: "left" },
  { key: "assyItemName", caption: "공정품명", align: "left" },
  { key: "assyItemNo", caption: "공정품번", align: "left" },
  { key: "orderQty", caption: "작업지시수량", align: "right" },
  { key: "itemName", caption: "자재명", align: "left" },
  { key: "itemNo", caption: "자재번호", align: "left" },
  { key: "qty", caption: "출고요청수량", align: "right" },
  { key: "progQty", caption: "출고수량", align: "right" },
  { key: "leftQty", caption: "미출고수량", align: "right" },
  { key: "inQty", caption: "투입수량", align: "right" },
  { key: "notInQty", caption: "미투입수량", align: "right" },
  { key: "itemSeq", caption: "품목내부코드", align: "right" },
  { key: "workOrderSeq", caption: "작업지시Seq", align: "right" },
  { key: "workOrderSerl", caption: "작업지시Serl", align: "right" },
];

function cellText(row: Row, key: keyof Row & string, align: Align): string {
  const v = row[key];
  if (v === null || v === undefined) return "";
  if (typeof v === "number" && align === "right") {
    return v.toLocaleString("ko-KR");
  }
  return String(v);
}

export default function RowsGrid({ rows }: { rows: Row[] }) {
  return (
    <div className="min-h-0 flex-1 overflow-auto rounded border border-zinc-200 bg-white">
      <table className="w-full border-collapse text-sm">
        <thead className="sticky top-0 z-10 bg-zinc-100">
          <tr>
            {COLUMNS.map((c) => (
              <th
                key={c.key}
                className={`border-b border-zinc-200 px-2 py-1.5 font-semibold whitespace-nowrap ${
                  c.align === "right" ? "text-right" : "text-left"
                }`}
              >
                {c.caption}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={`${row.workOrderSeq ?? "x"}-${row.itemSeq ?? "x"}-${i}`}
              className="odd:bg-white even:bg-zinc-50 hover:bg-amber-50"
            >
              {COLUMNS.map((c) => (
                <td
                  key={c.key}
                  className={`border-b border-zinc-100 px-2 py-1 whitespace-nowrap ${
                    c.align === "right" ? "text-right" : "text-left"
                  }`}
                >
                  {cellText(row, c.key, c.align)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
