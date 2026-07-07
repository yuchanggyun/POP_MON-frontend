// app/(protected)/pop/_shared/ProcFlowCrossTab.tsx
// 공정흐름별 완료확인 크로스탭 (PgmSeq 2003812) — 원화면 Lua 색상규칙 재현.
// 짝수행 #DBEEF3, 완료셀 #66FF99/#0000FF, 행높이 60, ModelName 세로병합, 총공수 빨강.
// work-entry 모달과 /pop/proc-flow-status 페이지가 공유한다.

"use client";

import type { ProcTypeStatus } from "./procFlowApi";

const HEADER_CLS =
  "sticky top-0 z-10 border border-[#aab4c0] bg-[#dce7f3] px-1.5 py-1 text-center text-[12px] font-bold text-[#1b2430]";

export function ProcFlowCrossTab({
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

  // 기종 컬럼 세로 병합 (연속 동일 ModelName rowspan — 원화면 MergeColumns)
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
          <th className={HEADER_CLS} style={{ minWidth: 70 }}>기종</th>
          <th className={HEADER_CLS} style={{ minWidth: 100 }}>제작호기</th>
          <th className={HEADER_CLS} style={{ minWidth: 300 }}>
            생산완료여부 및 생산옵션
          </th>
          <th className={HEADER_CLS} style={{ minWidth: 90, color: "#FF0000" }}>
            총공수
          </th>
          {data.columns.map((c) => (
            <th key={c.ColIDX} className={HEADER_CLS} style={{ minWidth: 140 }}>
              {c.Title ?? ""}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rowsSorted.map((r, idx) => {
          const stripe = idx % 2 === 0 ? "#DBEEF3" : "#FFFFFF";
          const td = "border border-[#c3c9d1] px-1.5 py-1 align-middle";
          const span = rowSpan.get(r.RowIDX);
          return (
            <tr key={r.RowIDX} style={{ height: 60 }}>
              {span ? (
                <td
                  rowSpan={span}
                  className={`${td} text-center text-[13px] font-bold`}
                  style={{ backgroundColor: "#FFFFFF" }}
                >
                  {r.ModelName ?? ""}
                </td>
              ) : null}
              <td
                className={`${td} text-center text-[13px] font-bold`}
                style={{ backgroundColor: stripe }}
              >
                {r.SerialNo ?? ""}
              </td>
              <td
                className={`${td} whitespace-pre-line text-left text-[11px] font-bold`}
                style={{ backgroundColor: stripe }}
              >
                {r.ProdPlanNo ?? ""}
              </td>
              <td
                className={`${td} text-right text-[12px] font-bold`}
                style={{ backgroundColor: stripe, color: "#FF0000" }}
              >
                {r.TotWorkTime ?? ""}
              </td>
              {data.columns.map((c) => {
                const v = cellMap.get(`${r.RowIDX}-${c.ColIDX}`) ?? "";
                const done = v.startsWith("완료");
                return (
                  <td
                    key={c.ColIDX}
                    className={`${td} whitespace-pre-line text-center text-[11px] ${done ? "font-bold" : ""}`}
                    style={{
                      backgroundColor: done ? "#66FF99" : stripe,
                      color: done ? "#0000FF" : "#000000",
                    }}
                  >
                    {v}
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
              className="p-4 text-center text-[12px] text-[#8a93a0]"
            >
              데이터 없음
            </td>
          </tr>
        ) : null}
      </tbody>
    </table>
  );
}
