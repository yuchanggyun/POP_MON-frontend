// app/(protected)/pop/daily-work-list/_components/PivotGrid.tsx
// SSNew/SSNew2 재현: 2행 헤더(고정 2컬럼 rowspan + '제N 공정흐름유형' colspan 그룹) +
// 기종 세로 병합(브리프 E: Lua MergeColumns {ModelName,0}) +
// Tab2 멀티라인 셀(StatusValue의 CHAR(13) 개행, 브리프 E ActiveColumnStyle Height=150)
// 화면11 채택-delta: Tab1 행 식별 결함(동일 기종/호기 조합이 서로 다른 생산계획을 다중 보유,
// 실측 69쌍/최다 49건 — recon 2026-08-25-2003614-screen11-recon.md §0/§7) 해소를 위해
// showProdPlanNo=true일 때 "생산계획번호" 컬럼을 병기한다.
// 리뷰 픽스(2026-08-25): 라벨 "생산계획번호"=값 ProdPlanSeq(내부 시퀀스)는 오답이었다.
// 조회 SP는 ProdPlanNo를 출력하지 않아(recon §7) 백엔드가 별도 read-only 보조조회로
// _TPDMPSDailyProdPlan.ProdPlanNo를 채워 넣는다(SP/서비스 무변경). 값은 prodPlanNo를
// 우선 표시하고, 보조조회 미매칭(빈 문자열)일 때만 prodPlanSeq로 폴백한다.
"use client";

import type { CSSProperties } from "react";
import type { PivotColumn, PivotRow } from "../_lib/api";

const BORDER = "border border-[#c3c9d1]";
const HEADER_CLS =
  "border border-[#aab4c0] bg-[#dce7f3] px-1 py-1 text-center text-[12px] font-bold text-[#1b2430]";
const MODEL_W = 110;
const SERIAL_W = 92;
const PRODPLAN_W = 108;

/** 기종(ModelName) 세로 병합 — 연속 동일값 구간의 시작 행에만 rowSpan 부여 */
function modelSpans(rows: PivotRow[]): number[] {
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

export default function PivotGrid({
  columns,
  rows,
  loading,
  queried,
  multiline = false,
  showProdPlanNo = false,
}: {
  columns: PivotColumn[];
  rows: PivotRow[];
  loading: boolean;
  queried: boolean;
  /** Tab2 셀은 CHAR(13) 개행으로 여러 값이 이어붙을 수 있음(브리프 E) */
  multiline?: boolean;
  /** Tab1 전용 — 행 식별 개선(생산계획번호 컬럼 병기, screen11 delta) */
  showProdPlanNo?: boolean;
}) {
  const groups: { titleSeq: number; groupTitle: string; cols: PivotColumn[] }[] = [];
  for (const col of columns) {
    const last = groups[groups.length - 1];
    if (last && last.titleSeq === col.titleSeq) last.cols.push(col);
    else groups.push({ titleSeq: col.titleSeq, groupTitle: col.groupTitle, cols: [col] });
  }
  const spans = modelSpans(rows);

  const stickyLeft = (left: number, width: number): CSSProperties => ({
    position: "sticky",
    left,
    minWidth: width,
    maxWidth: width,
  });

  return (
    <div className="h-full overflow-auto bg-white">
      <table className="border-collapse" style={{ minWidth: "100%" }}>
        <thead className="sticky top-0 z-20">
          <tr>
            <th
              rowSpan={2}
              className={HEADER_CLS}
              style={{ ...stickyLeft(0, MODEL_W), zIndex: 30 }}
            >
              기종
            </th>
            <th
              rowSpan={2}
              className={HEADER_CLS}
              style={{ ...stickyLeft(MODEL_W, SERIAL_W), zIndex: 30 }}
            >
              호기
            </th>
            {showProdPlanNo ? (
              <th
                rowSpan={2}
                className={HEADER_CLS}
                style={{
                  ...stickyLeft(MODEL_W + SERIAL_W, PRODPLAN_W),
                  zIndex: 30,
                }}
              >
                생산계획번호
              </th>
            ) : null}
            {groups.map((g) => (
              <th key={g.titleSeq} colSpan={g.cols.length} className={HEADER_CLS}>
                {g.groupTitle}
              </th>
            ))}
          </tr>
          <tr>
            {columns.map((c) => (
              <th key={c.colIdx} className={HEADER_CLS} style={{ minWidth: 130 }}>
                {c.subTitle}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.rowIdx} style={{ height: multiline ? 150 : 32 }}>
              {spans[i] > 0 ? (
                <td
                  rowSpan={spans[i]}
                  className={`${BORDER} bg-white px-1 text-center text-[13px] font-bold text-[#0000FF]`}
                  style={stickyLeft(0, MODEL_W)}
                >
                  {r.modelName}
                </td>
              ) : null}
              <td
                className={`${BORDER} bg-white px-1 text-center text-[13px] font-bold text-[#0000FF]`}
                style={stickyLeft(MODEL_W, SERIAL_W)}
              >
                {r.serialNo}
              </td>
              {showProdPlanNo ? (
                <td
                  className={`${BORDER} bg-white px-1 text-center text-[12px] text-[#454e5c]`}
                  style={stickyLeft(MODEL_W + SERIAL_W, PRODPLAN_W)}
                >
                  {r.prodPlanNo || r.prodPlanSeq}
                </td>
              ) : null}
              {columns.map((c) => (
                <td
                  key={c.colIdx}
                  className={`${BORDER} px-2 text-[12px] ${
                    multiline ? "align-top whitespace-pre-line" : "text-center"
                  }`}
                >
                  {r.cells[String(c.colIdx)] ?? ""}
                </td>
              ))}
            </tr>
          ))}
          {!loading && rows.length === 0 ? (
            <tr>
              <td
                colSpan={2 + (showProdPlanNo ? 1 : 0) + columns.length}
                className="px-2 py-6 text-center text-[12px] text-[#5c6675]"
              >
                {queried
                  ? "조회 결과가 없습니다."
                  : "조회 조건을 입력하고 [조회]를 누르세요."}
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}
