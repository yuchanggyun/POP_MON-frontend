// app/(protected)/monit/cp/daily/grid/status/_components/DailyMonitoringGridLayout.tsx
"use client";

import type { ProcData, ProcRow, ProcStatus } from "../../../../../_shared/_lib/types";
import type { LayoutSection } from "../../../../_config/monitoringLayout";
import ProcessSection from "../../../../../_shared/_components/monitoring/ProcessSection";

export default function DailyMonitoringGridLayout({
                                                    rows,
                                                    loading,
                                                    layout,
                                                    rowMinHeight = 100,
                                                    headerTint,
                                                    headerAccent,
                                                    filterStatuses,
                                                    cellVariant,
                                                    overflowBehavior,
                                                    onCellClick,
                                                  }: {
  rows: ProcRow[];
  loading: boolean;
  layout: LayoutSection[];
  rowMinHeight?: number;
  headerTint?: string;
  headerAccent?: string;
  filterStatuses?: ProcStatus[];
  cellVariant?: "normal" | "compact" | "minimal" | "waiting" | "minimal-compact";
  overflowBehavior?: "double-rows-minimal-compact";
  onCellClick?: (cell: ProcData, section: LayoutSection) => void;
}) {
  const leftSections = layout.filter((section) => section.zone !== "right");
  const rightSections = layout.filter((section) => section.zone === "right");

  if (loading && rows.length === 0) {
    return (
      <div className="px-7 py-5 pb-9">
        <div className="px-4 py-7 text-center font-semibold text-slate-500">
          데이터를 불러오는 중입니다.
        </div>
      </div>
    );
  }

  if (!loading && rows.length === 0) {
    return (
      <div className="px-7 py-5 pb-9">
        <div className="px-4 py-7 text-center font-semibold text-slate-500">
          표시할 공정 데이터가 없습니다.
        </div>
      </div>
    );
  }

  return (
    <div className="px-7 py-5 pb-5 overflow-auto">
      <div className="grid gap-4 min-w-[1600px] grid-cols-[minmax(0,70fr)_minmax(0,30fr)]">
        {/* 왼쪽 공정 그리드 */}
        <div
          className="grid gap-3"
          style={{
            gridTemplateRows: `repeat(7, minmax(${rowMinHeight}px, 1fr))`,
            gridTemplateColumns: "repeat(7, 1fr)",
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

        {/* 오른쪽 공정 스택 - flexbox 방식 */}
        {rightSections.length > 0 && (
          <div
            className="flex flex-col gap-3"
            style={{
              height: `calc(${rowMinHeight * 7}px + 12px * 6)`, // 7행 높이 + gap
            }}
          >
            {rightSections.map((section) => (
              <div
                key={section.key}
                style={{
                  flex: section.rows || 1, // rows 값만큼 flex 비율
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
        )}
      </div>
    </div>
  );
}