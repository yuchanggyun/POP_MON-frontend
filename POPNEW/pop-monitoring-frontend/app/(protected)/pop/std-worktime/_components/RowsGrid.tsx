// app/(protected)/pop/std-worktime/_components/RowsGrid.tsx
// 브리프 C표 실출력 9컬럼 그대로(§6b 그리드 정의의 TotWorkTime/StatusValue는 dead code로 미출력).
import type { Row } from "../_lib/api";

const COLUMNS: { key: keyof Row & string; caption: string; align: "left" | "right" }[] = [
  { key: "templateSeq", caption: "TemplateSeq", align: "right" },
  { key: "prodPlanNo", caption: "생산계획번호", align: "left" },
  { key: "modelName", caption: "기종", align: "left" },
  { key: "serialNo", caption: "호기", align: "left" },
  { key: "process1", caption: "공정1", align: "left" },
  { key: "process2", caption: "공정2", align: "left" },
  { key: "process3", caption: "공정3", align: "left" },
  { key: "process4", caption: "공정4", align: "left" },
  { key: "process5", caption: "공정5", align: "left" },
];

export default function RowsGrid({ rows }: { rows: Row[] }) {
  return (
    <div className="min-h-0 flex-1 overflow-auto rounded border border-zinc-200 bg-white">
      <table className="w-full border-collapse text-sm">
        <thead className="sticky top-0 bg-zinc-100">
          <tr>
            {COLUMNS.map((c) => (
              <th key={c.key} className="border-b border-zinc-200 px-2 py-1.5 text-left font-semibold">
                {c.caption}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="odd:bg-white even:bg-zinc-50">
              {COLUMNS.map((c) => (
                <td
                  key={c.key}
                  className={`border-b border-zinc-100 px-2 py-1 ${c.align === "right" ? "text-right tabular-nums" : ""}`}
                >
                  {row[c.key] === null || row[c.key] === undefined ? "" : String(row[c.key])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
