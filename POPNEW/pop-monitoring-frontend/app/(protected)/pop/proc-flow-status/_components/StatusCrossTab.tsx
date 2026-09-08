// app/(protected)/pop/proc-flow-status/_components/StatusCrossTab.tsx
// 공정흐름별 완료확인(PgmSeq 2003812) 크로스탭 — A안 소프트 카드 (proc-flow-manage 디자인 통일).
// 완료 셀 = 은은한 녹색(#eafaf0)+완료일(MM-DD)+공정명, 미완 = 옅은 회색. 호기별 진행률 바 + 총공수(주황).
// 기종 세로병합·희소행렬 결합 로직은 공유 ProcFlowCrossTab 계승 (조회 전용, 쓰기 없음).
// ⚠ 공유 pop/_shared/ProcFlowCrossTab(work-entry 모달 공유)는 무수정 — 본 컴포넌트는 화면 전용 fork.

"use client";

import type { ProcTypeStatus } from "../../_shared/procFlowApi";
import {
  barColor,
  C_DONE_BG,
  C_DONE_FG,
  C_DONE_PROC,
  C_TODO_FG,
  C_TOT,
  parseCell,
  rowProgress,
} from "../_lib/ui";

const TH =
  "sticky top-0 z-10 bg-[#fafbfd] px-2.5 py-2 text-left text-[11px] font-bold tracking-[0.02em] text-[#6b7a90] border-b border-[#eef1f5]";
const TD = "border-b border-[#f4f6f9] px-2.5 py-1.5 align-middle";

export function StatusCrossTab({
  data,
  isLoading,
  isError,
}: {
  data: ProcTypeStatus;
  isLoading: boolean;
  isError: boolean;
}) {
  const cellMap = new Map<string, string>();
  for (const c of data.cells)
    cellMap.set(`${c.RowIDX}-${c.ColIDX}`, c.StatusValue ?? "");

  // 기종 세로병합 (연속 동일 ModelName rowspan — 원 MergeColumns)
  const rowsSorted = [...data.rows].sort((a, b) => a.RowIDX - b.RowIDX);
  const rowSpan = new Map<number, number>();
  for (let i = 0; i < rowsSorted.length; ) {
    let j = i + 1;
    while (
      j < rowsSorted.length &&
      rowsSorted[j].ModelName === rowsSorted[i].ModelName
    )
      j++;
    rowSpan.set(rowsSorted[i].RowIDX, j - i);
    i = j;
  }

  if (isError) {
    return <p className="p-4 text-[13px] text-[#c22]">조회 실패</p>;
  }

  return (
    <table className="w-full border-collapse whitespace-nowrap">
      <thead>
        <tr>
          <th className={TH} style={{ minWidth: 70 }}>기종</th>
          <th className={TH} style={{ minWidth: 60, textAlign: "center" }}>제작호기</th>
          <th className={TH} style={{ minWidth: 260 }}>생산완료여부 및 생산옵션</th>
          <th className={TH} style={{ minWidth: 100, textAlign: "right" }}>진행률·총공수</th>
          {data.columns.map((c) => (
            <th key={c.ColIDX} className={TH} style={{ minWidth: 116, textAlign: "center" }}>
              {c.Title ?? ""}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rowsSorted.map((r, idx) => {
          const span = rowSpan.get(r.RowIDX);
          const isOddRow = idx % 2 === 1;
          const rowBg = isOddRow ? "#fcfdff" : "#ffffff";
          const statusValues = data.columns.map(
            (c) => cellMap.get(`${r.RowIDX}-${c.ColIDX}`) ?? "",
          );
          const prog = rowProgress(statusValues);
          const barCol = barColor(prog.pct);
          return (
            <tr key={r.RowIDX} style={{ height: 54 }}>
              {span ? (
                <td
                  rowSpan={span}
                  className={`${TD} text-center text-[13px] font-extrabold text-[#1b2942]`}
                  style={{ backgroundColor: "#f7f9fc" }}
                >
                  {r.ModelName ?? ""}
                </td>
              ) : null}
              <td
                className={`${TD} text-center text-[13px] font-extrabold text-[#33415c]`}
                style={{ backgroundColor: rowBg }}
              >
                {r.SerialNo ?? ""}
              </td>
              <td
                className={`${TD} whitespace-pre-line text-left text-[11px] text-[#5a6b82]`}
                style={{ backgroundColor: rowBg, maxWidth: 320 }}
              >
                {r.ProdPlanNo ?? ""}
              </td>
              <td className={`${TD} text-right`} style={{ backgroundColor: rowBg }}>
                <div className="text-[12px] font-extrabold" style={{ color: C_TOT }}>
                  {r.TotWorkTime ?? ""}
                </div>
                <div className="mt-1 inline-flex items-center gap-1.5">
                  <span className="inline-block h-[5px] w-[52px] overflow-hidden rounded-full bg-[#eef1f6]">
                    <i
                      className="block h-full rounded-full"
                      style={{ width: `${prog.pct}%`, backgroundColor: barCol }}
                    />
                  </span>
                  <span className="text-[10.5px] font-bold" style={{ color: barCol }}>
                    {prog.pct}%
                  </span>
                </div>
              </td>
              {data.columns.map((c) => {
                const cell = parseCell(cellMap.get(`${r.RowIDX}-${c.ColIDX}`));
                if (cell.proc === "" && cell.date === "") {
                  return (
                    <td key={c.ColIDX} className={`${TD} text-center`} style={{ backgroundColor: rowBg }} />
                  );
                }
                const fullDate =
                  (cellMap.get(`${r.RowIDX}-${c.ColIDX}`) ?? "")
                    .split("\n")[0]
                    ?.trim() ?? "";
                return (
                  <td
                    key={c.ColIDX}
                    className={`${TD} text-center`}
                    style={{ backgroundColor: rowBg }}
                    title={fullDate}
                  >
                    <div
                      className="rounded-lg px-1 py-1"
                      style={{ backgroundColor: cell.done ? C_DONE_BG : "transparent" }}
                    >
                      <div
                        className="text-[12px] font-extrabold"
                        style={{ color: cell.done ? C_DONE_FG : C_TODO_FG }}
                      >
                        {cell.done ? "완료" : "미완"}
                        {cell.date ? (
                          <span className="ml-1 text-[10px] font-semibold text-[#7fa98d]">
                            {cell.date}
                          </span>
                        ) : null}
                      </div>
                      <div
                        className="text-[10px] font-semibold"
                        style={{ color: cell.done ? C_DONE_PROC : C_TODO_FG }}
                      >
                        {cell.proc}
                      </div>
                    </div>
                  </td>
                );
              })}
            </tr>
          );
        })}
        {!isLoading && rowsSorted.length === 0 ? (
          <tr>
            <td
              colSpan={4 + data.columns.length}
              className="p-4 text-center text-[12px] text-[#5c6675]"
            >
              데이터 없음
            </td>
          </tr>
        ) : null}
      </tbody>
    </table>
  );
}
