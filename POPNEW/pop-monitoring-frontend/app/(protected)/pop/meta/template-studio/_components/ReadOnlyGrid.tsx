// app/(protected)/pop/meta/template-studio/_components/ReadOnlyGrid.tsx
// 읽기전용 표 — 스튜디오 Item/스케줄 그리드 공용(편집·코드헬프 없음).
// UI: "Steelworks Console" pmx-grid(sticky 헤더·32px 행) 정렬.
import "../../../_meta-crud/meta-theme.css";
import { isLastProcLabel } from "../behaviors";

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
    <div className="max-h-[320px] min-h-[120px] overflow-auto rounded-[4px] border border-[var(--pmx-line)]">
      <table className="pmx-grid w-full border-collapse">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.field}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, idx) => (
            <tr key={String(r[keyField] ?? idx)} className="!cursor-default hover:!bg-transparent">
              {columns.map((c) => (
                <td key={c.field} className="whitespace-nowrap">
                  {cellText(r, c.field)}
                </td>
              ))}
            </tr>
          ))}
          {rows.length === 0 ? (
            <tr className="!cursor-default hover:!bg-transparent">
              <td
                colSpan={columns.length}
                className="px-2 py-4 text-center text-[12px] text-[var(--pmx-faint)]"
              >
                {emptyLabel}
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}
