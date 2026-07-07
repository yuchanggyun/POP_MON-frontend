// app/(protected)/pop/proc-type-work/_components/SummaryGrid.tsx
// SSNew2 재현: 2행 헤더(고정 4컬럼 rowspan + '제N 공정흐름유형' colspan 쌍),
// Lua 스타일(짝수행 #DBEEF3, 기종 세로병합, 파랑/빨강 텍스트) — 스펙 §1.4

"use client";

import type { CSSProperties } from "react";
import type { SummaryColumn, SummaryRow } from "../_lib/api";

const EVEN_ROW_BG = "#DBEEF3"; // Lua -2363661 (ARGB) — 짝수행(0-base) 행 전체
const ODD_ROW_BG = "#FFFFFF";
const BLUE = "#0000FF";
const RED = "#FF0000";
const BORDER = "border border-[#c3c9d1]";
const HEADER_CLS =
  "border border-[#aab4c0] bg-[#dce7f3] px-1 py-1 text-center text-[12px] font-bold text-[#1b2430]";

/** 고정 컬럼 폭 (Lua Width 실측: ProdPlanNo 160 / TotWorkTime 130, 유형 220 / 작업공수 120) */
const W = { rowNum: 36, model: 110, serial: 92, planNo: 160, totWork: 130, type: 220, hours: 120 };
const FIXED_LEFT = {
  rowNum: 0,
  model: W.rowNum,
  serial: W.rowNum + W.model,
  planNo: W.rowNum + W.model + W.serial,
  totWork: W.rowNum + W.model + W.serial + W.planNo,
};

function rowBg(rowIdx: number): string {
  return rowIdx % 2 === 0 ? EVEN_ROW_BG : ODD_ROW_BG;
}

/** 기종(ModelName) 세로 병합 — Lua MergeColumns {ModelName,0} (연속 동일값) */
function modelSpans(rows: SummaryRow[]): number[] {
  const spans = rows.map(() => 0);
  let start = 0;
  for (let i = 1; i <= rows.length; i++) {
    if (i === rows.length || rows[i].modelName !== rows[start].modelName) {
      spans[start] = i - start;
      start = i;
    }
  }
  return spans;
}

export function SummaryGrid({
  columns,
  rows,
  loading,
  queried,
}: {
  columns: SummaryColumn[];
  rows: SummaryRow[];
  loading: boolean;
  queried: boolean;
}) {
  const groups: { titleSeq: number; groupTitle: string; cols: SummaryColumn[] }[] = [];
  for (const col of columns) {
    const last = groups[groups.length - 1];
    if (last && last.titleSeq === col.titleSeq) last.cols.push(col);
    else groups.push({ titleSeq: col.titleSeq, groupTitle: col.groupTitle, cols: [col] });
  }
  const spans = modelSpans(rows);

  const stickyHeader = (left: number, width: number): CSSProperties => ({
    position: "sticky",
    left,
    zIndex: 30,
    minWidth: width,
    maxWidth: width,
  });
  const stickyCell = (left: number, width: number, bg: string): CSSProperties => ({
    position: "sticky",
    left,
    zIndex: 10,
    minWidth: width,
    maxWidth: width,
    backgroundColor: bg,
  });

  return (
    <div className="h-full overflow-auto bg-white">
      <table className="border-collapse" style={{ minWidth: "100%" }}>
        <thead className="sticky top-0 z-20">
          <tr>
            <th rowSpan={2} className={HEADER_CLS} style={stickyHeader(FIXED_LEFT.rowNum, W.rowNum)} />
            <th rowSpan={2} className={HEADER_CLS} style={stickyHeader(FIXED_LEFT.model, W.model)}>
              기종
            </th>
            <th rowSpan={2} className={HEADER_CLS} style={stickyHeader(FIXED_LEFT.serial, W.serial)}>
              호기
            </th>
            <th rowSpan={2} className={HEADER_CLS} style={stickyHeader(FIXED_LEFT.planNo, W.planNo)}>
              생산계획번호
            </th>
            <th
              rowSpan={2}
              className={HEADER_CLS}
              style={{ ...stickyHeader(FIXED_LEFT.totWork, W.totWork), color: RED }}
            >
              총공수
            </th>
            {groups.map((g) => (
              <th key={g.titleSeq} colSpan={g.cols.length} className={HEADER_CLS}>
                {g.groupTitle}
              </th>
            ))}
          </tr>
          <tr>
            {columns.map((c) => (
              <th
                key={c.colIdx}
                className={HEADER_CLS}
                style={{
                  minWidth: c.kind === "type" ? W.type : W.hours,
                  maxWidth: c.kind === "type" ? W.type : W.hours,
                }}
              >
                {c.subTitle}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const bg = rowBg(r.rowIdx);
            return (
              <tr key={r.rowIdx} style={{ height: 52 }}>
                <td
                  className={`${BORDER} bg-[#eef0f3] text-center text-[11px] text-[#5b6470]`}
                  style={{ ...stickyCell(FIXED_LEFT.rowNum, W.rowNum, "#eef0f3") }}
                >
                  {i + 1}
                </td>
                {spans[i] > 0 ? (
                  <td
                    rowSpan={spans[i]}
                    className={`${BORDER} px-1 text-center text-[13px] font-bold`}
                    style={{ ...stickyCell(FIXED_LEFT.model, W.model, bg), color: BLUE }}
                  >
                    {r.modelName}
                  </td>
                ) : null}
                <td
                  className={`${BORDER} px-1 text-center text-[13px] font-bold`}
                  style={{ ...stickyCell(FIXED_LEFT.serial, W.serial, bg), color: BLUE }}
                >
                  {r.serialNo}
                </td>
                <td
                  className={`${BORDER} px-2 text-right text-[13px] font-bold`}
                  style={{ ...stickyCell(FIXED_LEFT.planNo, W.planNo, bg), color: BLUE }}
                >
                  {r.prodPlanNo}
                </td>
                <td
                  className={`${BORDER} px-2 text-right text-[13px] font-bold`}
                  style={{ ...stickyCell(FIXED_LEFT.totWork, W.totWork, bg), color: RED }}
                >
                  {r.totWorkTime}
                </td>
                {columns.map((c) => {
                  const value = r.cells[String(c.colIdx)] ?? "";
                  return c.kind === "type" ? (
                    <td
                      key={c.colIdx}
                      className={`${BORDER} px-1 text-center text-[12px] font-bold`}
                      style={{ backgroundColor: bg, color: BLUE }}
                    >
                      {value}
                    </td>
                  ) : (
                    <td
                      key={c.colIdx}
                      className={`${BORDER} px-2 text-right text-[14px] font-bold text-black`}
                      style={{ backgroundColor: bg }}
                    >
                      {value}
                    </td>
                  );
                })}
              </tr>
            );
          })}
          {!loading && rows.length === 0 ? (
            <tr>
              <td
                colSpan={5 + columns.length}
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
