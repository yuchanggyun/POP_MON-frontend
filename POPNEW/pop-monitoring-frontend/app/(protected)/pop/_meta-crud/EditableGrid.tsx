"use client";
import { SearchSelect } from "../_shared/SearchSelect";
import { CrudRow } from "./useCrudGrid";
import { ScreenColumn } from "./types";

interface ComboItem {
  seq: number;
  name: string;
}

interface Props {
  columns: ScreenColumn[];
  rows: CrudRow[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
  onRowDoubleClick: (key: string) => void; // Init Lua 재현: 더블클릭 → 편집 진입
  onCellChange: (key: string, field: string, value: unknown) => void;
  comboItems: Record<number, ComboItem[]>;
}

const STATE_BADGE: Record<string, { label: string; cls: string }> = {
  A: { label: "신규", cls: "bg-blue-100 text-blue-700" },
  U: { label: "수정", cls: "bg-amber-100 text-amber-700" },
  D: { label: "삭제", cls: "bg-red-100 text-red-700" },
};

export default function EditableGrid({
  columns,
  rows,
  selectedKey,
  onSelect,
  onRowDoubleClick,
  onCellChange,
  comboItems,
}: Props) {
  const visibleCols = columns.filter((c) => !c.hidden).sort((a, b) => a.col - b.col);

  const renderCell = (row: CrudRow, col: ScreenColumn) => {
    const value = row.data[col.dataField];
    const editable = row.editing && !col.readOnly && row.state !== "D";
    if (!editable) {
      if (col.cellType === 4) return <input type="checkbox" checked={value === 1 || value === "1"} readOnly />;
      return (
        <span className={col.cellType === 1 ? "block text-right tabular-nums" : undefined}>
          {String(value ?? "")}
        </span>
      );
    }
    if (col.cellType === 2) {
      // 그리드 코드헬프 셀: dataField는 표시명(이름)을 담는다. SearchSelect는 seq 공간에서 동작하므로
      // 현재 이름값에서 seq를 역룩업해 선택값으로 넘긴다. onChange(seq)는 소비 화면의 transform
      // (behaviors.applyCellChange)이 seq→(seq필드,이름필드)로 해석한다(escape-hatch). 콤보 name 유일 가정.
      const chItems = comboItems[col.codeHelpConst] ?? [];
      const curSeq = chItems.find((it) => String(it.name) === String(value ?? ""))?.seq ?? 0;
      return (
        <div onClick={(e) => e.stopPropagation()}>
          <SearchSelect
            items={chItems}
            value={Number(curSeq) || 0}
            onChange={(seq: number) => onCellChange(row.key, col.dataField, seq)}
            placeholder={col.title || "선택"}
          />
        </div>
      );
    }
    return (
      <input
        type={col.cellType === 1 ? "number" : col.cellType === 6 ? "date" : "text"}
        maxLength={col.maxLength > 0 ? col.maxLength : undefined}
        className="w-full rounded border border-blue-300 px-1 text-sm"
        value={String(value ?? "")}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => onCellChange(row.key, col.dataField, e.target.value)}
      />
    );
  };

  return (
    <div className="overflow-x-auto rounded border border-gray-200">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="sticky top-0 bg-gray-100 text-gray-700">
            <th className="w-10 border-b border-gray-200 px-2 py-1.5">#</th>
            <th className="w-14 border-b border-gray-200 px-2 py-1.5">상태</th>
            {visibleCols.map((c) => (
              <th key={c.dataField} className="border-b border-gray-200 px-2 py-1.5 text-left">
                {c.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td
                colSpan={visibleCols.length + 2}
                className="px-2 py-8 text-center text-gray-400"
              >
                조회 결과가 없습니다
              </td>
            </tr>
          )}
          {rows.map((row, i) => (
            <tr
              key={row.key}
              onClick={() => onSelect(row.key)}
              onDoubleClick={() => onRowDoubleClick(row.key)}
              className={[
                "cursor-pointer border-b border-gray-100",
                row.key === selectedKey ? "bg-blue-50" : "hover:bg-gray-50",
                row.state === "D" ? "line-through opacity-50" : "",
              ].join(" ")}
            >
              <td className="px-2 py-1 text-center text-gray-400">{i + 1}</td>
              <td className="px-2 py-1 text-center">
                {row.state && (
                  <span className={`rounded px-1.5 py-0.5 text-xs ${STATE_BADGE[row.state].cls}`}>
                    {STATE_BADGE[row.state].label}
                  </span>
                )}
              </td>
              {visibleCols.map((c) => (
                <td key={c.dataField} className="px-2 py-1">
                  {renderCell(row, c)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
