"use client";
// "Steelworks Console" 그리드 — sticky 헤더, 32px 고밀도 행, 선택=페트롤 인셋 바,
// 상태=아웃라인 칩, 숫자 tabular-nums. (2026-07-22 UI 전면 재정비)
import "./meta-theme.css";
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
  // 애디티브 옵셔널: 미지정 시(화면1-6) 동작 무변경. 지정 시 해당 셀은 잠금(비편집·음영) 표시.
  isCellLocked?: (row: CrudRow, col: ScreenColumn) => boolean;
  // 애디티브 옵셔널(화면9 요청 2026-09-03): 행 단위 표시 클래스·상태칸 보조 배지. 미지정 시 동작 무변경.
  // rowBadge는 CRUD 상태(A/U/D) 배지가 없는 행에만 표시된다(상태 배지 우선).
  rowClassName?: (row: CrudRow) => string;
  rowBadge?: (row: CrudRow) => { label: string; cls: string } | null;
}

const STATE_BADGE: Record<string, { label: string; cls: string }> = {
  A: { label: "신규", cls: "pmx-chip pmx-chip-new" },
  U: { label: "수정", cls: "pmx-chip pmx-chip-mod" },
  D: { label: "삭제", cls: "pmx-chip pmx-chip-del" },
};

// 일시 셀(CellType 6) 표시 포맷 — SP는 datetime/문자열 반환. YYYY-MM-DD HH:MM 로.
function formatDateTime(v: unknown): string {
  const s = String(v ?? "").trim();
  if (!s) return "";
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}`;
  return s; // 예상 밖 포맷은 원문
}

export default function EditableGrid({
  columns,
  rows,
  selectedKey,
  onSelect,
  onRowDoubleClick,
  onCellChange,
  comboItems,
  isCellLocked,
  rowClassName,
  rowBadge,
}: Props) {
  const visibleCols = columns.filter((c) => !c.hidden).sort((a, b) => a.col - b.col);

  const renderCell = (row: CrudRow, col: ScreenColumn) => {
    const value = row.data[col.dataField];
    // CellType 6(일시)은 표시 전용 — 편집 대상 제외. isCellLocked 미지정 시 항상 false(기존 동작 동일).
    const editable =
      row.editing && !col.readOnly && row.state !== "D" && col.cellType !== 6 && !(isCellLocked?.(row, col));

    if (!editable) {
      if (col.cellType === 4) {
        const checked =
          value === 1 || String(value ?? "").trim() === "1";
        return <input type="checkbox" checked={checked} readOnly />;
      }
      if (col.cellType === 6) {
        return <span className="whitespace-nowrap text-gray-600">{formatDateTime(value)}</span>;
      }
      return (
        <span
          className={
            col.cellType === 1
              ? "block whitespace-nowrap text-right tabular-nums"
              : "whitespace-nowrap"
          }
        >
          {String(value ?? "")}
        </span>
      );
    }
    if (col.cellType === 4) {
      const checked = value === 1 || String(value ?? "").trim() === "1";
      return (
        <input
          type="checkbox"
          checked={checked}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => onCellChange(row.key, col.dataField, e.target.checked ? "1" : "0")}
        />
      );
    }
    if (col.cellType === 2) {
      const chItems = comboItems[col.codeHelpConst] ?? [];
      // seqField 있으면 동반 seq 필드에서 직접(비유일 name 안전), 없으면 이름 역룩업(화면1 폴백)
      const curSeq = col.seqField
        ? Number(row.data[col.seqField]) || 0
        : chItems.find((it) => String(it.name) === String(value ?? ""))?.seq ?? 0;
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
        type={col.cellType === 1 ? "number" : "text"}
        maxLength={col.maxLength > 0 ? col.maxLength : undefined}
        className="pmx-control h-[26px] w-full min-w-[70px] bg-[#fbfdfc]"
        value={String(value ?? "")}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => onCellChange(row.key, col.dataField, e.target.value)}
      />
    );
  };

  return (
    <div className="overflow-x-auto rounded-[4px] border border-[var(--pmx-line)]">
      <table className="pmx-grid w-full border-collapse">
        <thead>
          <tr>
            <th className="w-10 !text-center">#</th>
            <th className="w-16 !text-center">상태</th>
            {visibleCols.map((c) => (
              <th key={c.dataField}>{c.title}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr className="!cursor-default hover:!bg-transparent">
              <td
                colSpan={visibleCols.length + 2}
                className="px-2 py-10 text-center text-[13px] text-[var(--pmx-faint)]"
              >
                조회 결과가 없습니다 — 조회조건을 지정하고 조회하세요
              </td>
            </tr>
          )}
          {rows.map((row, i) => (
            <tr
              key={row.key}
              onClick={() => onSelect(row.key)}
              onDoubleClick={() => onRowDoubleClick(row.key)}
              className={[
                row.key === selectedKey ? "pmx-selected" : "",
                row.state === "D" ? "pmx-deleted" : "",
                rowClassName?.(row) ?? "",
              ].join(" ")}
            >
              <td className="text-center font-mono text-[11px] tabular-nums text-[var(--pmx-faint)]">
                {i + 1}
              </td>
              <td className="text-center">
                {row.state ? (
                  <span className={STATE_BADGE[row.state].cls}>
                    {STATE_BADGE[row.state].label}
                  </span>
                ) : (() => {
                  const b = rowBadge?.(row);
                  return b ? <span className={b.cls}>{b.label}</span> : null;
                })()}
              </td>
              {visibleCols.map((c) => (
                <td key={c.dataField}>{renderCell(row, c)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
