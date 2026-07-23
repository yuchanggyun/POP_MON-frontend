// app/(protected)/pop/proc-type-work/_components/EnhancedGrid.tsx
// 식별 개선 뷰 v2 — 시안 심사(D 121/C 116/A 114, 3렌즈) 합성안:
//   D(Dense Pro Light) 골격: 셀 내 마이크로 바(폭∝공수, 단일 최대 대비)·빈 셀 '–'·
//     기종 소계 행·유형별 합계 행(점유%)·유형명 헤더 승격
//   C 이식: 공수순 정렬(토글), E 이식: 월 상위 3 ①②③ 랭크 글리프(단일 액센트)
// 'ERP 원형' 뷰(SummaryGrid)와 토글 병행 — 데이터는 동일 SP 결과.

"use client";

import { useMemo, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import type { SummaryColumn, SummaryRow } from "../_lib/api";
import {
  formatMinHMM,
  formatMinKorean,
  formatShare,
  parseHoursToMin,
  parseKoreanHoursToMin,
} from "../_lib/format";

// 색/보더는 A안(소프트 카드) 계열 — unit-progress/_lib/ui.ts와 동일 팔레트
const INK = "#26324a";
const SUB = "#8a93a3";
const EMPTY_INK = "#b8c2cf";
const ACCENT = "#e0592e"; // 월 상위 3 전용 단일 액센트
const BAR_FILL = "#3b82f6";
const BAR_TRACK = "#eef1f5";
const BORDER = "border border-[#f0f3f7]";
const HEADER_CLS =
  "border border-[#e9edf3] bg-[#f0f6ff] px-1.5 py-1.5 text-center align-middle";
const BLOCK_BG = ["#ffffff", "#fafbfd"];
const HOVER_BG = "#f7f9fc";
const SUBTOTAL_BG = "#f4f6fa";
const TOTAL_BG = "#eef1f5";

const RANK_GLYPH = ["①", "②", "③"];

const W = { rowNum: 40, model: 104, serial: 88, planNo: 150, totWork: 168, group: 138 };
const LEFT = {
  rowNum: 0,
  model: W.rowNum,
  serial: W.rowNum + W.model,
  planNo: W.rowNum + W.model + W.serial,
  totWork: W.rowNum + W.model + W.serial + W.planNo,
};
const ID_SPAN_W = W.model + W.serial + W.planNo; // 소계/합계 라벨 셀(colSpan 3) 폭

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

/** 그룹별 파생값: 대표 유형명(최빈 비공백), 열 합계(분) */
interface GroupStat {
  dominantType: string;
  sumMin: number;
}

function groupStats(groups: FlowGroup[], rows: SummaryRow[]): Map<number, GroupStat> {
  const map = new Map<number, GroupStat>();
  for (const g of groups) {
    const freq = new Map<string, number>();
    let sumMin = 0;
    for (const r of rows) {
      const t = g.typeColIdx != null ? (r.cells[String(g.typeColIdx)] ?? "") : "";
      if (t) freq.set(t, (freq.get(t) ?? 0) + 1);
      const h = g.hoursColIdx != null ? (r.cells[String(g.hoursColIdx)] ?? "") : "";
      const min = h ? parseHoursToMin(h) : null;
      if (min != null) sumMin += min;
    }
    let dominantType = "";
    let best = 0;
    for (const [t, n] of freq) {
      if (n > best) {
        best = n;
        dominantType = t;
      }
    }
    map.set(g.titleSeq, { dominantType, sumMin });
  }
  return map;
}

/** 기종(ModelName) 연속 블록 (ERP 순서 모드 전용) */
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

function rowTotalMin(r: SummaryRow): number {
  return parseKoreanHoursToMin(r.totWorkTime) ?? 0;
}

export function EnhancedGrid({
  columns,
  rows,
  loading,
  queried,
  showEmpty,
  sortByHours,
}: {
  columns: SummaryColumn[];
  rows: SummaryRow[];
  loading: boolean;
  queried: boolean;
  showEmpty: boolean;
  sortByHours: boolean;
}) {
  const [hoverRow, setHoverRow] = useState<number | null>(null);

  const groups = useMemo(() => buildGroups(columns, rows), [columns, rows]);
  const visibleGroups = useMemo(
    () => (showEmpty ? groups : groups.filter((g) => g.hasHours)),
    [groups, showEmpty],
  );
  const stats = useMemo(() => groupStats(groups, rows), [groups, rows]);

  const orderedRows = useMemo(
    () =>
      sortByHours
        ? rows.slice().sort((a, b) => rowTotalMin(b) - rowTotalMin(a))
        : rows,
    [rows, sortByHours],
  );

  // 기종 병합/소계는 ERP 순서 모드에서만 (공수순은 블록이 깨짐 — 순위 스캔 전용)
  const blocks = useMemo(
    () => (sortByHours ? [] : modelBlocks(orderedRows)),
    [orderedRows, sortByHours],
  );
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
    () => Math.max(1, ...rows.map(rowTotalMin)),
    [rows],
  );
  const grandTotalMin = useMemo(
    () => rows.reduce((acc, r) => acc + rowTotalMin(r), 0),
    [rows],
  );

  // 단일 최대(바 공통 스케일) + 월 상위 3 셀 (rowIdx:colIdx → 0-base 순위)
  const { maxCellMin, top3 } = useMemo(() => {
    const cells: { key: string; min: number }[] = [];
    for (const r of rows) {
      for (const g of groups) {
        if (g.hoursColIdx == null) continue;
        const v = r.cells[String(g.hoursColIdx)] ?? "";
        const min = v ? parseHoursToMin(v) : null;
        if (min != null && min > 0)
          cells.push({ key: `${r.rowIdx}:${g.hoursColIdx}`, min });
      }
    }
    cells.sort((a, b) => b.min - a.min);
    const rank = new Map<string, number>();
    cells.slice(0, 3).forEach((c, i) => rank.set(c.key, i));
    return { maxCellMin: cells.length ? cells[0].min : 0, top3: rank };
  }, [rows, groups]);

  const sticky = (left: number, width: number, z: number): CSSProperties => ({
    position: "sticky",
    left,
    zIndex: z,
    minWidth: width,
    maxWidth: width,
  });

  /** 소계/합계 행 공용 렌더 */
  const summaryRow = (
    key: string,
    label: string,
    totalMin: number,
    perGroupMin: (g: FlowGroup) => number | null,
    bg: string,
    showShare: boolean,
    topCls: string,
  ) => (
    <tr key={key} style={{ height: 40 }}>
      <td className={`${BORDER} ${topCls}`} style={{ ...sticky(LEFT.rowNum, W.rowNum, 10), backgroundColor: bg }} />
      <td
        colSpan={3}
        className={`${BORDER} ${topCls} px-2 text-right text-[12px] font-bold`}
        style={{ ...sticky(LEFT.model, ID_SPAN_W, 10), color: SUB, backgroundColor: bg }}
      >
        {label}
      </td>
      <td
        className={`${BORDER} ${topCls} px-2 text-right text-[13.5px] font-bold tabular-nums`}
        style={{ ...sticky(LEFT.totWork, W.totWork, 10), color: INK, backgroundColor: bg }}
      >
        {formatMinKorean(totalMin)}
        {showShare ? (
          <span className="ml-1 text-[10.5px] font-normal" style={{ color: SUB }}>
            100%
          </span>
        ) : null}
      </td>
      {visibleGroups.map((g) => {
        const min = perGroupMin(g);
        return (
          <td
            key={g.titleSeq}
            className={`${BORDER} ${topCls} px-1.5 text-center text-[12.5px] font-bold tabular-nums`}
            style={{ backgroundColor: bg, color: min ? INK : EMPTY_INK }}
          >
            {min ? (
              <>
                {formatMinHMM(min)}
                {showShare ? (
                  <span className="ml-1 text-[10px] font-normal" style={{ color: SUB }}>
                    {formatShare(min, grandTotalMin)}
                  </span>
                ) : null}
              </>
            ) : (
              "–"
            )}
          </td>
        );
      })}
    </tr>
  );

  /** 블록별 그룹 소계 (기종 소계 행용) */
  const blockGroupMin = (b: { start: number; span: number }, g: FlowGroup): number | null => {
    if (g.hoursColIdx == null) return null;
    let sum = 0;
    for (let i = b.start; i < b.start + b.span; i++) {
      const v = orderedRows[i].cells[String(g.hoursColIdx)] ?? "";
      const min = v ? parseHoursToMin(v) : null;
      if (min != null) sum += min;
    }
    return sum > 0 ? sum : null;
  };

  const bodyRows: ReactNode[] = [];
  orderedRows.forEach((r, i) => {
    const isBlockFirst = spanOfRow.has(i);
    const topCls = !sortByHours && isBlockFirst && i > 0 ? "border-t-2 border-t-[#dbe2ec]" : "";
    const blockBg = sortByHours
      ? "#ffffff"
      : BLOCK_BG[(blockIndexOfRow.get(i) ?? 0) % 2];
    const bg = hoverRow === i ? HOVER_BG : blockBg;
    const totalMin = rowTotalMin(r);

    bodyRows.push(
      <tr
        key={`r${r.rowIdx}`}
        style={{ height: 54 }}
        onMouseEnter={() => setHoverRow(i)}
        onMouseLeave={() => setHoverRow(null)}
      >
        <td
          className={`${BORDER} ${topCls} text-center text-[11px]`}
          style={{ ...sticky(LEFT.rowNum, W.rowNum, 10), backgroundColor: bg, color: SUB }}
        >
          {sortByHours ? <span className="font-bold text-[12px]">{i + 1}위</span> : i + 1}
        </td>
        {sortByHours || isBlockFirst ? (
          <td
            rowSpan={sortByHours ? 1 : spanOfRow.get(i)}
            className={`${BORDER} ${topCls} px-1 text-center text-[13.5px] font-bold`}
            style={{
              ...sticky(LEFT.model, W.model, 10),
              backgroundColor: sortByHours ? bg : blockBg,
              color: INK,
            }}
          >
            {r.modelName}
          </td>
        ) : null}
        <td
          className={`${BORDER} ${topCls} px-1 text-center text-[13px] font-bold`}
          style={{ ...sticky(LEFT.serial, W.serial, 10), backgroundColor: bg, color: INK }}
        >
          {r.serialNo}
        </td>
        <td
          className={`${BORDER} ${topCls} px-2 text-right text-[12px] tabular-nums`}
          style={{ ...sticky(LEFT.planNo, W.planNo, 10), backgroundColor: bg, color: "#44546b" }}
        >
          {r.prodPlanNo}
        </td>
        <td
          className={`${BORDER} ${topCls} px-2 align-middle`}
          style={{ ...sticky(LEFT.totWork, W.totWork, 10), backgroundColor: bg }}
        >
          <div className="text-right text-[14px] font-bold tabular-nums" style={{ color: INK }}>
            {r.totWorkTime}
          </div>
          <div
            className="mt-1 h-[4px] w-full overflow-hidden rounded-sm"
            style={{ backgroundColor: BAR_TRACK }}
            aria-hidden
          >
            <div
              className="h-full rounded-sm"
              style={{
                width: `${Math.min(100, (totalMin / maxTotalMin) * 100)}%`,
                backgroundColor: BAR_FILL,
              }}
            />
          </div>
        </td>
        {visibleGroups.map((g) => {
          const typeName = g.typeColIdx != null ? (r.cells[String(g.typeColIdx)] ?? "") : "";
          const hoursText = g.hoursColIdx != null ? (r.cells[String(g.hoursColIdx)] ?? "") : "";
          const min = hoursText ? parseHoursToMin(hoursText) : null;
          const dominant = stats.get(g.titleSeq)?.dominantType ?? "";
          const rank = min != null ? top3.get(`${r.rowIdx}:${g.hoursColIdx}`) : undefined;
          const isMax = rank === 0;
          const tooltip = [
            `제${g.titleSeq} 공정흐름유형`,
            typeName || "(유형 없음)",
            min != null ? `작업공수 ${hoursText} (${formatMinKorean(min)})` : "작업공수 없음",
            rank != null ? `이번 달 상위 ${rank + 1}위` : "",
          ]
            .filter(Boolean)
            .join("\n");
          return (
            <td
              key={g.titleSeq}
              className={`${BORDER} ${topCls} px-2 py-1 align-middle`}
              style={{
                backgroundColor: bg,
                minWidth: W.group,
                maxWidth: W.group,
                boxShadow: isMax ? `inset 0 0 0 2px ${ACCENT}` : undefined,
              }}
              title={tooltip}
            >
              {min != null ? (
                <>
                  <div className="flex items-baseline justify-center gap-1">
                    <span className="text-[14px] font-bold tabular-nums" style={{ color: INK }}>
                      {hoursText}
                    </span>
                    {rank != null ? (
                      <span className="text-[13px] font-bold" style={{ color: ACCENT }}>
                        {RANK_GLYPH[rank]}
                      </span>
                    ) : null}
                  </div>
                  <div
                    className="mx-auto mt-1 h-[3px] w-[86%] overflow-hidden rounded-sm"
                    style={{ backgroundColor: BAR_TRACK }}
                    aria-hidden
                  >
                    <div
                      className="h-full rounded-sm"
                      style={{
                        width: `${maxCellMin > 0 ? Math.min(100, (min / maxCellMin) * 100) : 0}%`,
                        backgroundColor: BAR_FILL,
                      }}
                    />
                  </div>
                  {typeName && typeName !== dominant ? (
                    <div className="mt-0.5 truncate text-center text-[10px]" style={{ color: SUB }}>
                      {typeName}
                    </div>
                  ) : null}
                </>
              ) : (
                <div className="text-center text-[13px]" style={{ color: EMPTY_INK }}>
                  –
                </div>
              )}
            </td>
          );
        })}
      </tr>,
    );

    // 기종 소계 행 (ERP 순서 모드, 2대 이상 블록의 마지막 행 뒤)
    if (!sortByHours) {
      const bi = blockIndexOfRow.get(i);
      const block = bi != null ? blocks[bi] : undefined;
      if (block && block.span >= 2 && i === block.start + block.span - 1) {
        const blockTotal = orderedRows
          .slice(block.start, block.start + block.span)
          .reduce((acc, row) => acc + rowTotalMin(row), 0);
        bodyRows.push(
          summaryRow(
            `sub${r.rowIdx}`,
            `${r.modelName} 소계 · ${block.span}대`,
            blockTotal,
            (g) => blockGroupMin(block, g),
            SUBTOTAL_BG,
            false,
            "",
          ),
        );
      }
    }
  });

  return (
    <div className="h-full overflow-auto bg-white">
      <table className="border-collapse" style={{ minWidth: "100%" }}>
        <thead className="sticky top-0 z-20">
          <tr>
            <th className={HEADER_CLS} style={sticky(LEFT.rowNum, W.rowNum, 30)} />
            <th className={HEADER_CLS} style={sticky(LEFT.model, W.model, 30)}>
              <span className="text-[12px] font-bold text-[#26324a]">기종</span>
            </th>
            <th className={HEADER_CLS} style={sticky(LEFT.serial, W.serial, 30)}>
              <span className="text-[12px] font-bold text-[#26324a]">호기</span>
            </th>
            <th className={HEADER_CLS} style={sticky(LEFT.planNo, W.planNo, 30)}>
              <span className="text-[12px] font-bold text-[#26324a]">생산계획번호</span>
            </th>
            <th className={HEADER_CLS} style={sticky(LEFT.totWork, W.totWork, 30)}>
              <span className="text-[12px] font-bold text-[#26324a]">총공수</span>
            </th>
            {visibleGroups.map((g) => {
              const dominant = stats.get(g.titleSeq)?.dominantType ?? "";
              return (
                <th
                  key={g.titleSeq}
                  className={HEADER_CLS}
                  style={{ minWidth: W.group, maxWidth: W.group }}
                  title={`제${g.titleSeq} 공정흐름유형${dominant ? `\n${dominant}` : ""}`}
                >
                  <div className="text-[11px] font-bold text-[#26324a]">
                    제{g.titleSeq} <span className="font-normal text-[#8a93a3]">유형</span>
                  </div>
                  {dominant ? (
                    <div className="truncate text-[10.5px] font-normal text-[#8a93a3]">
                      {dominant}
                    </div>
                  ) : null}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {bodyRows}
          {!loading && rows.length === 0 ? (
            <tr>
              <td
                colSpan={5 + visibleGroups.length}
                className="px-2 py-6 text-center text-[12px] text-[#98a3b3]"
              >
                {queried ? "조회 결과가 없습니다." : "조회 조건을 선택하고 [조회]를 누르세요."}
              </td>
            </tr>
          ) : null}
        </tbody>
        {rows.length > 0 ? (
          <tfoot className="sticky bottom-0 z-20">
            {summaryRow(
              "grand",
              `유형별 합계 · 전체 ${rows.length}대`,
              grandTotalMin,
              (g) => {
                const s = stats.get(g.titleSeq);
                return s && s.sumMin > 0 ? s.sumMin : null;
              },
              TOTAL_BG,
              true,
              "border-t-2 border-t-[#dbe2ec]",
            )}
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}
