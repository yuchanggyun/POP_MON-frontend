// app/(protected)/pop/meta/template-studio/_components/ReadOnlyGrid.tsx
// 읽기전용 표 — 스튜디오 Item/스케줄 그리드 공용(편집·코드헬프 없음, proc-error/ErrorTable.tsx 표 스타일 준용).

import { isLastProcLabel } from "../behaviors";

const TH_CLS =
  "sticky top-0 whitespace-nowrap border-b border-gray-200 bg-gray-50 px-2 py-1.5 text-left text-[11px] font-bold text-gray-500";
const TD_CLS = "whitespace-nowrap px-2 py-1 text-[12px] text-gray-700";

export interface ReadOnlyColumn {
  field: string;
  label: string;
}

/** IsLastProc(nchar 패딩)만 template-rules.ts isFinalRow 동형 trim 판정, 나머지는 값 그대로 표시. */
function cellText(row: Record<string, unknown>, field: string): string {
  if (field === "IsLastProc") return isLastProcLabel(row[field]);
  const v = row[field];
  return v == null || v === "" ? "-" : String(v);
}

export function ReadOnlyGrid({
  columns,
  rows,
  keyField,
  emptyLabel,
}: {
  columns: ReadOnlyColumn[];
  rows: Record<string, unknown>[];
  keyField: string;
  emptyLabel: string;
}) {
  return (
    <div className="max-h-[320px] min-h-[120px] overflow-auto border border-gray-200">
      <table className="w-full border-collapse">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.field} className={TH_CLS}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, idx) => (
            <tr key={String(r[keyField] ?? idx)} className="border-b border-gray-100">
              {columns.map((c) => (
                <td key={c.field} className={TD_CLS}>
                  {cellText(r, c.field)}
                </td>
              ))}
            </tr>
          ))}
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-2 py-4 text-center text-[12px] text-gray-400">
                {emptyLabel}
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}
