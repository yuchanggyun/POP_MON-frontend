// app/(protected)/monit/cp/_components/monitoring/MonitoringGridLayout.tsx

import type { ProcData, ProcRow, ProcStatus } from "../../_lib/types";
import { LAYOUT_CONFIG, type LayoutSection } from "../../_config/monitoringLayout";
import ProcessSection from "./ProcessSection";

export default function MonitoringGridLayout({
  rows,
  loading,
  layout = LAYOUT_CONFIG,
  rowMinHeight = 200,
  headerTint,
  headerAccent,
  filterStatuses,
  cellVariant,
  overflowBehavior,
  leftGridCols = 7,
  gridSplit = [79, 21],
  onCellClick,
}: {
  rows: ProcRow[];
  loading: boolean;
  layout?: LayoutSection[];
  rowMinHeight?: number;
  headerTint?: string;
  headerAccent?: string;
  filterStatuses?: ProcStatus[];
  cellVariant?:
    | "normal"
    | "compact"
    | "minimal"
    | "minimal-stat"
    | "waiting"
    | "minimal-compact";
  overflowBehavior?: "double-rows-minimal-compact";
  leftGridCols?: number;
  gridSplit?: [number, number];
  onCellClick?: (cell: ProcData, section: LayoutSection) => void;
}) {
  const leftSections = layout.filter((section) => section.zone !== "right");
  const rightSections = layout.filter((section) => section.zone === "right");

  if (loading && rows.length === 0) {
    return (
      <div className="px-7 py-5 pb-9">
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-10 text-center text-[13px] font-semibold text-slate-500 shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
          데이터를 불러오는 중입니다.
        </div>
      </div>
    );
  }

  if (!loading && rows.length === 0) {
    return (
      <div className="px-7 py-5 pb-9">
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 px-4 py-10 text-center text-[13px] font-semibold text-slate-500">
          표시할 공정 데이터가 없습니다.
        </div>
      </div>
    );
  }

  return (
    <div className="px-7 py-5 pb-9 overflow-auto">
      <div
        className="grid gap-4 min-w-[1600px]"
        style={{
          gridTemplateColumns: `minmax(0, ${gridSplit[0]}fr) minmax(0, ${gridSplit[1]}fr)`,
        }}
      >
        {/* 왼쪽 공정 그리드 */}
        <div
          className="grid gap-3"
          style={{
            gridTemplateRows: `repeat(5, minmax(${rowMinHeight}px, 1fr))`,
            gridTemplateColumns: `repeat(${leftGridCols}, 1fr)`,
          }}
        >
          {leftSections.map((section) => (
            <div
              key={section.key}
              className="self-start"
              style={{
                gridRow: section.gridRow,
                gridColumn: section.gridColumn,
              }}
            >
              <ProcessSection
                section={section}
                rows={rows}
                headerTint={headerTint}
                headerAccent={headerAccent}
                filterStatuses={filterStatuses}
                cellVariant={cellVariant}
                overflowBehavior={overflowBehavior}
                onCellClick={onCellClick}
              />
            </div>
          ))}
        </div>

        {/* 오른쪽 공정 스택 */}
        {rightSections.length > 0 && (
          <div className="flex flex-col gap-3">
            {rightSections.map((section) => (
              <ProcessSection
                key={section.key}
                section={section}
                rows={rows}
                headerTint={headerTint}
                headerAccent={headerAccent}
                filterStatuses={filterStatuses}
                cellVariant={cellVariant}
                overflowBehavior={overflowBehavior}
                onCellClick={onCellClick}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
