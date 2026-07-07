// app/(protected)/pop/proc-type-work/_components/EnhancedGrid.tsx
// 식별 개선 뷰: 유형+공수 통합 셀(1컬럼/그룹) + 공수 없는 유형 접기 +
// 공수 히트 스케일(4단계) + 기종 블록 밴딩 + 총공수 비례 바.
// ERP 원형 뷰(SummaryGrid)와 토글로 병행 — 데이터는 동일 SP 결과.

"use client";

import { useMemo, useState } from "react";
import type { CSSProperties } from "react";
import type { SummaryColumn, SummaryRow } from "../_lib/api";
import {
  bucketOf,
  formatMinKorean,
  parseHoursToMin,
  parseKoreanHoursToMin,
} from "../_lib/format";

const INK = "#1b2430";
const MUTED = "#7b8794";
const BORDER = "border border-[#c9d2dc]";
const HEADER_CLS =
  "border border-[#aab4c0] bg-[#eef3f9] px-1 py-1.5 text-center text-[11px] font-bold text-[#334155]";
/** 기종 블록 밴딩(줄무늬가 행이 아니라 기종 경계를 따라감) */
const BLOCK_BG = ["#ffffff", "#f2f6fa"];
const HOVER_BG = "#fdebd7";
const BAR_FILL = "#6da7ec";
const BAR_TRACK = "#e7edf4";

const W = { rowNum: 36, model: 104, serial: 88, planNo: 150, totWork: 168, group: 138 };
const LEFT = {
  rowNum: 0,
  model: W.rowNum,
  serial: W.rowNum + W.model,
  planNo: W.rowNum + W.model + W.serial,
  totWork: W.rowNum + W.model + W.serial + W.planNo,
};

export interface FlowGroup {
  titleSeq: number;
  groupTitle: string;
  typeColIdx: number | null;
  hoursColIdx: number | null;
  hasHours: boolean;
}

export function buildGroups(
  columns: SummaryColumn[],
  rows: SummaryRow[],
): FlowGroup[] {
  const bySeq = new Map<number, FlowGroup>();
  for (const c of columns) {
    let g = bySeq.get(c.titleSeq);
    if (!g) {
      g = {
        titleSeq: c.titleSeq,
        groupTitle: c.groupTitle,
        typeColIdx: null,
        hoursColIdx: null,
        hasHours: false,
      };
      bySeq.set(c.titleSeq, g);
    }
    if (c.kind === "type") g.typeColIdx = c.colIdx;
    else g.hoursColIdx = c.colIdx;
  }
  for (const g of bySeq.values()) {
    if (g.hoursColIdx == null) continue;
    g.hasHours = rows.some((r) => (r.cells[String(g.hoursColIdx)] ?? "") !== "");
  }
  return [...bySeq.values()].sort((a, b) => a.titleSeq - b.titleSeq);
}

/** 기종(ModelName) 연속 블록: [시작 인덱스, 행 수] */
function modelBlocks(rows: SummaryRow[]): { start: number; span: number }[] {
  const blocks: { start: number; span: number }[] = [];
  let start = 0;
  for (let i = 1; i <= rows.length; i++) {
    if (i === rows.length || rows[i].modelName !== rows[start].modelName) {
      blocks.push({ start, span: i - start });
      start = i;
    }
  }
  return blocks;
}

export function EnhancedGrid({
  columns,
  rows,
  loading,
  queried,
  showEmpty,
}: {
  columns: SummaryColumn[];
  rows: SummaryRow[];
  loading: boolean;
  queried: boolean;
  showEmpty: boolean;
}) {
  const [hoverRow, setHoverRow] = useState<number | null>(null);

  const groups = useMemo(() => buildGroups(columns, rows), [columns, rows]);
  const visibleGroups = useMemo(
    () => (showEmpty ? groups : groups.filter((g) => g.hasHours)),
    [groups, showEmpty],
  );
  const blocks = useMemo(() => modelBlocks(rows), [rows]);
  const blockIndexOfRow = useMemo(() => {
    const map = new Map<number, number>();
    blocks.forEach((b, bi) => {
      for (let i = b.start; i < b.start + b.span; i++) map.set(i, bi);
    });
    return map;
  }, [blocks]);
  const spanOfRow = useMemo(() => {
    const map = new Map<number, number>();
    blocks.forEach((b) => map.set(b.start, b.span));
    return map;
  }, [blocks]);
  const maxTotalMin = useMemo(
    () =>
      Math.max(
        1,
        ...rows.map((r) => parseKoreanHoursToMin(r.totWorkTime) ?? 0),
      ),
    [rows],
  );

  const sticky = (left: number, width: number, z: number): CSSProperties => ({
    position: "sticky",
    left,
    zIndex: z,
    minWidth: width,
    maxWidth: width,
  });

  const idCellBg = (rowIdx: number): string =>
    hoverRow === rowIdx ? HOVER_BG : BLOCK_BG[(blockIndexOfRow.get(rowIdx) ?? 0) % 2];

  return (
    <div className="h-full overflow-auto bg-white">
      <table className="border-collapse" style={{ minWidth: "100%" }}>
        <thead className="sticky top-0 z-20">
          <tr>
            <th className={HEADER_CLS} style={sticky(LEFT.rowNum, W.rowNum, 30)} />
            <th className={HEADER_CLS} style={sticky(LEFT.model, W.model, 30)}>
              기종
            </th>
            <th className={HEADER_CLS} style={sticky(LEFT.serial, W.serial, 30)}>
              호기
            </th>
            <th className={HEADER_CLS} style={sticky(LEFT.planNo, W.planNo, 30)}>
              생산계획번호
            </th>
            <th className={HEADER_CLS} style={sticky(LEFT.totWork, W.totWork, 30)}>
              총공수
            </th>
            {visibleGroups.map((g) => (
              <th
                key={g.titleSeq}
                className={HEADER_CLS}
                style={{ minWidth: W.group, maxWidth: W.group }}
              >
                <span className="text-[12px] text-[#16233a]">제{g.titleSeq}</span>{" "}
                <span className="font-normal text-[#64748b]">공정흐름유형</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const isBlockFirst = spanOfRow.has(i);
            const rowTopCls = isBlockFirst && i > 0 ? "border-t-2 border-t-[#9fb0c2]" : "";
            const bg = idCellBg(i);
            const totalMin = parseKoreanHoursToMin(r.totWorkTime);
            return (
              <tr
                key={r.rowIdx}
                style={{ height: 56 }}
                onMouseEnter={() => setHoverRow(i)}
                onMouseLeave={() => setHoverRow(null)}
              >
                <td
                  className={`${BORDER} ${rowTopCls} text-center text-[11px] text-[#5b6470]`}
                  style={{ ...sticky(LEFT.rowNum, W.rowNum, 10), backgroundColor: bg }}
                >
                  {i + 1}
                </td>
                {isBlockFirst ? (
                  <td
                    rowSpan={spanOfRow.get(i)}
                    className={`${BORDER} ${rowTopCls} px-1 text-center text-[14px] font-bold`}
                    style={{
                      ...sticky(LEFT.model, W.model, 10),
                      backgroundColor: BLOCK_BG[(blockIndexOfRow.get(i) ?? 0) % 2],
                      color: "#16233a",
                    }}
                  >
                    {r.modelName}
                  </td>
                ) : null}
                <td
                  className={`${BORDER} ${rowTopCls} px-1 text-center text-[13px] font-bold`}
                  style={{ ...sticky(LEFT.serial, W.serial, 10), backgroundColor: bg, color: "#16233a" }}
                >
                  {r.serialNo}
                </td>
                <td
                  className={`${BORDER} ${rowTopCls} px-2 text-right text-[12.5px]`}
                  style={{ ...sticky(LEFT.planNo, W.planNo, 10), backgroundColor: bg, color: "#3d4c5e" }}
                >
                  {r.prodPlanNo}
                </td>
                <td
                  className={`${BORDER} ${rowTopCls} px-2 align-middle`}
                  style={{ ...sticky(LEFT.totWork, W.totWork, 10), backgroundColor: bg }}
                >
                  <div
                    className="text-right text-[14px] font-bold tabular-nums"
                    style={{ color: INK }}
                  >
                    {r.totWorkTime}
                  </div>
                  <div
                    className="mt-1 h-[5px] w-full overflow-hidden rounded-sm"
                    style={{ backgroundColor: BAR_TRACK }}
                    aria-hidden
                  >
                    <div
                      className="h-full rounded-sm"
                      style={{
                        width: `${Math.min(100, ((totalMin ?? 0) / maxTotalMin) * 100)}%`,
                        backgroundColor: BAR_FILL,
                      }}
                    />
                  </div>
                </td>
                {visibleGroups.map((g) => {
                  const typeName =
                    g.typeColIdx != null ? (r.cells[String(g.typeColIdx)] ?? "") : "";
                  const hoursText =
                    g.hoursColIdx != null ? (r.cells[String(g.hoursColIdx)] ?? "") : "";
                  const min = hoursText ? parseHoursToMin(hoursText) : null;
                  const bucket = min != null ? bucketOf(min) : null;
                  const cellBg = bucket ? bucket.bg : bg;
                  const tooltip = [
                    `제${g.titleSeq} 공정흐름유형`,
                    typeName || "(유형 없음)",
                    min != null
                      ? `작업공수 ${hoursText} (${formatMinKorean(min)})`
                      : "작업공수 없음",
                  ].join("\n");
                  return (
                    <td
                      key={g.titleSeq}
                      className={`${BORDER} ${rowTopCls} px-1.5 py-1 align-middle`}
                      style={{ backgroundColor: cellBg, minWidth: W.group, maxWidth: W.group }}
                      title={tooltip}
                    >
                      {typeName || hoursText ? (
                        <>
                          <div
                            className="truncate text-center text-[10.5px] leading-tight"
                            style={{ color: bucket ? bucket.subInk : MUTED }}
                          >
                            {typeName || "—"}
                          </div>
                          <div
                            className="text-center text-[16px] font-bold leading-tight tabular-nums"
                            style={{ color: bucket ? bucket.ink : "#c3ccd6" }}
                          >
                            {hoursText || "·"}
                          </div>
                        </>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            );
          })}
          {!loading && rows.length === 0 ? (
            <tr>
              <td
                colSpan={5 + visibleGroups.length}
                className="px-2 py-6 text-center text-[12px] text-[#8a93a0]"
              >
                {queried ? "조회 결과가 없습니다." : "조회 조건을 선택하고 [조회]를 누르세요."}
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}
