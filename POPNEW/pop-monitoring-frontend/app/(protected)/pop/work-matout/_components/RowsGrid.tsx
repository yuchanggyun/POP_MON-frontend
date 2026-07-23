// app/(protected)/pop/work-matout/_components/RowsGrid.tsx
// 브리프 C표 15컬럼 그대로 — 원화면 §6b 65컬럼 그리드 정의는 .71 유물이라 사용 안 함.
// Flag(A/B/C/D/E/Z)는 텍스트 그대로 표시 + 브리프 CASE 의미를 title 툴팁으로.
// 색상 처리는 브리프 H.2 보류 항목 — 구현하지 않는다.
import type { Row } from "../_lib/api";

/** 브리프 §E 근거 — Flag CASE 문 의미 (원화면 Lua는 A~D 4값만 색상 분기, .206 SP는 A~E/Z 6값 산출) */
export const FLAG_TITLES: Record<string, string> = {
  A: "자재출고 O · 생산투입 X",
  B: "이전월 자재출고 O · 금월 생산투입 O",
  C: "자재출고 O · POP공수 O",
  D: "자재출고 O · POP공수 X",
  E: "자재출고 X · POP공수 O",
  Z: "해당없음",
};

const COLUMNS: {
  key: keyof Row & string;
  caption: string;
  align: "left" | "right";
}[] = [
  { key: "workOrderNo", caption: "작업지시번호", align: "left" },
  { key: "workOrderNoMat", caption: "작업지시번호(자재출고)", align: "left" },
  { key: "workOrderSeq", caption: "작업지시Seq", align: "right" },
  { key: "workOrderSerl", caption: "작업지시Serl", align: "right" },
  { key: "prodPlanNo", caption: "생산계획번호", align: "left" },
  { key: "workingDate", caption: "작업년월", align: "left" },
  { key: "modelName", caption: "기종명", align: "left" },
  { key: "serialNo", caption: "호기", align: "left" },
  { key: "procTypeName", caption: "공정흐름명", align: "left" },
  { key: "templatProcNo", caption: "표준공정순번", align: "right" },
  { key: "toTalWorkTime", caption: "당월공수(HH:MM)", align: "right" },
  { key: "allToTalWorkTime", caption: "전체공수(HH:MM)", align: "right" },
  { key: "flag", caption: "구분", align: "left" },
  { key: "okQty", caption: "당월양품수량", align: "right" },
  { key: "allOKQty", caption: "전체양품수량", align: "right" },
];

function cellText(row: Row, key: keyof Row & string): string {
  const v = row[key];
  return v === null || v === undefined ? "" : String(v);
}

export default function RowsGrid({ rows }: { rows: Row[] }) {
  return (
    <div className="min-h-0 flex-1 overflow-auto rounded border border-zinc-200 bg-white">
      <table className="w-full border-collapse text-sm">
        <thead className="sticky top-0 bg-zinc-100">
          <tr>
            {COLUMNS.map((c) => (
              <th
                key={c.key}
                className="border-b border-zinc-200 px-2 py-1.5 text-left font-semibold whitespace-nowrap"
              >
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
                  title={c.key === "flag" ? (FLAG_TITLES[row.flag ?? ""] ?? undefined) : undefined}
                  className={`border-b border-zinc-100 px-2 py-1 ${
                    c.align === "right" ? "text-right tabular-nums" : ""
                  }`}
                >
                  {cellText(row, c.key)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
