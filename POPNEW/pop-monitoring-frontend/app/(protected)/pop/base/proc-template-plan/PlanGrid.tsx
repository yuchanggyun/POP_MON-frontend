"use client";
// 화면6 전용 그리드 — "Steelworks Console" 토큰 위에 '공정 트리 스케줄표'를 표현한다.
// · 그룹행(ProcTypeSeq=0): 로즈 섹션 밴드 + 좌측 3px 바 + 전컬럼 잠금 (원화면 Lua mtd3_exec4 포팅)
// · 공정명: SP 선행공백 → padding 들여쓰기(트리 계층)
// · 일자/시간/인원: 컴팩트 입력(원본이 nvarchar16 자유문자열이라 type=date/time 미사용)
// · 총공수: 파생값 표시 전용(저장 미포함)
// 공용 EditableGrid는 위 요구를 담지 못해 화면 로컬로 격리한다(엔진 무변경).
import "../../_meta-crud/meta-theme.css";
import type { SyntheticEvent } from "react";
import { SearchSelect } from "../../_shared/SearchSelect";
import type { CrudRow } from "../../_meta-crud/useCrudGrid";
import type { LookupRow, ScreenColumn } from "../../_meta-crud/types";
import { formatManHour, indentLevel, isLockedRow } from "./behaviors";

interface Props {
  columns: ScreenColumn[]; // config grids[1](SSNew2) 컬럼 — hidden 제외·col 순 정렬은 여기서
  rows: CrudRow[];
  procLocs: LookupRow[]; // 코드헬프 2000140
  selectedKey: string | null;
  onSelect: (key: string) => void;
  onCellChange: (key: string, field: string, value: unknown) => void;
}

const INPUT = "pmx-control h-[26px] bg-[#fbfdfc] px-1.5 text-[12.5px]";
const DAY_INPUT = `${INPUT} w-[56px] text-right tabular-nums`;
const TIME_INPUT = `${INPUT} w-[72px] text-center font-mono tabular-nums`;
const QTY_INPUT = `${INPUT} w-[64px] text-right tabular-nums`;
const INDENT_PX = 14;

const text = (v: unknown): string => String(v ?? "");
const stop = (e: SyntheticEvent) => e.stopPropagation();

function StateChip({ row }: { row: CrudRow }) {
  if (row.state === "A") {
    const unsaved = Number(row.data.ProcTypeSeq) <= 0;
    return (
      <span className="pmx-chip pmx-chip-new" title={unsaved ? "공정 미지정 행은 저장 시 제외됩니다" : undefined}>
        {unsaved ? "신규·제외" : "신규"}
      </span>
    );
  }
  if (row.state === "U") return <span className="pmx-chip pmx-chip-mod">수정</span>;
  return null;
}

export default function PlanGrid({ columns, rows, procLocs, selectedKey, onSelect, onCellChange }: Props) {
  const visible = columns.filter((c) => !c.hidden).sort((a, b) => a.col - b.col);

  const renderCell = (row: CrudRow, col: ScreenColumn) => {
    const v = row.data[col.dataField];
    const locked = isLockedRow(row);
    const set = (value: unknown) => onCellChange(row.key, col.dataField, value);

    switch (col.dataField) {
      case "ProcName":
        return (
          <span
            className={`block whitespace-nowrap ${locked ? "font-bold text-[#8a2b3d]" : "text-[var(--pmx-ink)]"}`}
            style={{ paddingLeft: indentLevel(v) * INDENT_PX }}
          >
            {text(v).trim()}
          </span>
        );
      case "StdWorkTime":
        return (
          <span className={`block text-right tabular-nums ${locked ? "text-[var(--pmx-faint)]" : ""}`}>{locked ? "0" : text(v)}</span>
        );
      case "AllManHour":
        return (
          <span className={`block text-right font-medium tabular-nums ${locked ? "text-[var(--pmx-faint)]" : ""}`}>
            {locked ? "0" : formatManHour(v)}
          </span>
        );
      case "ProcLocName":
        if (locked) return null;
        return (
          <div onClick={stop}>
            <SearchSelect
              items={procLocs}
              value={Number(row.data.ProcLocSeq) || 0}
              onChange={(seq: number) => set(seq)}
              placeholder="공정로케이션"
              width={190}
            />
          </div>
        );
      case "WorkStrDay":
      case "WorkEndDay":
        if (locked) return null;
        return (
          <input className={DAY_INPUT} maxLength={16} placeholder="일차" value={text(v)} onClick={stop} onChange={(e) => set(e.target.value)} />
        );
      case "WorkStrTime":
      case "WorkEndTime":
        if (locked) return null;
        return (
          <input className={TIME_INPUT} maxLength={16} placeholder="HH:MM" value={text(v)} onClick={stop} onChange={(e) => set(e.target.value)} />
        );
      case "WorkerQty":
        if (locked) return null;
        return (
          <input type="number" min={0} step={1} className={QTY_INPUT} value={text(v)} onClick={stop} onChange={(e) => set(e.target.value)} />
        );
      default:
        return <span className="whitespace-nowrap">{text(v)}</span>;
    }
  };

  return (
    <div className="overflow-x-auto rounded-[4px] border border-[var(--pmx-line)]">
      <table className="pmx-grid w-full border-collapse">
        <thead>
          <tr>
            <th className="w-10 !text-center">#</th>
            <th className="w-[76px] !text-center">상태</th>
            {visible.map((c) => (
              <th key={c.dataField} className={c.dataField === "ProcName" ? "min-w-[280px]" : ""}>
                {c.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr className="!cursor-default hover:!bg-transparent">
              <td colSpan={visible.length + 2} className="px-2 py-10 text-center text-[13px] text-[var(--pmx-faint)]">
                조회 결과가 없습니다 — 공정템플릿을 선택하고 조회하세요
              </td>
            </tr>
          )}
          {rows.map((row, i) => {
            const locked = isLockedRow(row);
            return (
              <tr
                key={row.key}
                onClick={() => onSelect(row.key)}
                className={[
                  locked ? "bg-[#fdf0f2] shadow-[inset_3px_0_0_#d9506a] hover:!bg-[#fae4e8]" : "",
                  row.key === selectedKey ? "pmx-selected" : "",
                ].join(" ")}
              >
                <td className="text-center font-mono text-[11px] tabular-nums text-[var(--pmx-faint)]">{i + 1}</td>
                <td className="text-center">{locked ? null : <StateChip row={row} />}</td>
                {visible.map((c) => (
                  <td key={c.dataField}>{renderCell(row, c)}</td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
