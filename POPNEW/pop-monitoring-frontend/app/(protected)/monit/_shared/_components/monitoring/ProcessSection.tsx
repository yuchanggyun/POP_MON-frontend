// app/(protected)/monit/_shared/_components/monitoring/ProcessSection.tsx

import type { ProcData, ProcRow, ProcStatus } from "../../_lib/types";
import type { LayoutSection } from "../../_config/layoutTypes";
import GridCell, { accentTextColor } from "../GridCell";
import { isProcData } from "../../_lib/utils";

export default function ProcessSection({
  section,
  rows,
  headerTint,
  headerAccent,
  filterStatuses,
  cellVariant,
  overflowBehavior,
  onCellClick,
}: {
  section: LayoutSection;
  rows: ProcRow[];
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
  onCellClick?: (cell: ProcData, section: LayoutSection) => void;
}) {
  // 해당 섹션의 procKey에 해당하는 데이터 수집
  const collectCellData = (): ProcData[] => {
    const cellData: ProcData[] = [];

    // 모든 rows를 순회하면서 해당 procKey의 데이터를 수집
    section.procKeys.forEach((procKey) => {
      rows.forEach((row) => {
        const cell = row?.[procKey];
        if (isProcData(cell)) {
          // filterStatuses가 설정되어 있으면 해당 status만 포함
          if (filterStatuses && filterStatuses.length > 0) {
            if (cell.status && filterStatuses.includes(cell.status)) {
              cellData.push(cell);
            }
          } else {
            cellData.push(cell);
          }
        }
      });
    });

    // waitingDays가 높은 순서대로 정렬
    cellData.sort((a, b) => {
      const waitingDaysA = a.waitingDays ? parseInt(a.waitingDays, 10) : 0;
      const waitingDaysB = b.waitingDays ? parseInt(b.waitingDays, 10) : 0;
      return waitingDaysB - waitingDaysA; // 내림차순 (높은 것부터)
    });

    return cellData;
  };

  const collectedData = collectCellData();
  const baseCellCount = section.rows * section.cols;
  // showAll: 칸수를 넘겨도 잘라내지 않는다. 넘치는 만큼 행을 늘려 전부 표시한다.
  // (기존 동작은 초과분을 조용히 버려서 헤더의 "N건"과 실제 표시 개수가 어긋났다)
  const requiredRows = Math.ceil(collectedData.length / section.cols);
  const shouldExpand =
    overflowBehavior === "double-rows-minimal-compact" && collectedData.length > baseCellCount;
  const displayRows = section.showAll
    ? Math.max(section.rows, requiredRows)
    : shouldExpand
    ? section.rows * 2
    : section.rows;
  const displayCellCount = displayRows * section.cols;
  const resolvedVariant =
    shouldExpand ? "minimal-compact" : cellVariant ?? section.variant ?? "normal";

  const cellData: (ProcData | null)[] = collectedData.slice(0, displayCellCount);
  while (cellData.length < displayCellCount) {
    cellData.push(null);
  }

  const accent = headerAccent ?? section.accent;
  const tint = headerTint ?? section.tint;

  const procDef = {
    key: section.key,
    title: section.title,
    accent: section.accent,
    tint: section.tint,
  };

  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
      {/* 섹션 제목 */}
      <div
        className="flex items-center justify-between rounded-xl px-3 py-2"
        style={{ backgroundColor: `${tint}66` }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="h-6 w-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: accent }}
            aria-hidden="true"
          />
          <span className="truncate text-[24px] leading-tight font-extrabold tracking-tight text-slate-900">
            {section.title}
          </span>
        </div>
        <span
          className="rounded-lg px-2 py-1 text-[13px] font-bold tabular-nums"
          style={{ backgroundColor: `${accent}1A`, color: accentTextColor(accent) }}
          aria-label={`${collectedData.length}건의 작업`}
        >
          {collectedData.length}건
        </span>
      </div>

      {/* 그리드 셀들 */}
      <div
        className="grid gap-2 min-w-0"
        style={{
          gridTemplateColumns: `repeat(${section.cols}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${displayRows}, 1fr)`,
        }}
      >
        {cellData.map((cell, idx) => (
          <GridCell
            key={idx}
            cell={cell}
            proc={procDef}
            variant={resolvedVariant}
            showProcessName={section.showProcessName}
            onClick={cell && onCellClick ? () => onCellClick(cell, section) : undefined}
          />
        ))}
      </div>
    </div>
  );
}
