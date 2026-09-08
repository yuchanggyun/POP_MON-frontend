// app/(protected)/monit/cp/daily/_components/GridTable.tsx

import type { ProcRow } from "../../../_shared/_lib/types";
import { PROCESS_DEFS } from "../../_lib/constants";
import { isProcData, isLineId } from "../../../_shared/_lib/utils";
import GridCell from "../../../_shared/_components/GridCell";

export default function GridTable({
  rows,
  loading,
}: {
  rows: ProcRow[];
  loading: boolean;
}) {
  return (
    <div className="px-7 py-5 pb-9 overflow-x-auto">
      <div
        className="grid gap-3.5 min-w-[1240px]"
        style={{
          gridTemplateColumns: `minmax(120px, 0.6fr) repeat(${PROCESS_DEFS.length}, minmax(200px, 1fr))`,
        }}
      >
        <div className="bg-gray-900 text-slate-200 rounded-xl text-center px-3 py-4 font-bold tracking-[0.12em] uppercase text-xl">
          라인
        </div>
        {PROCESS_DEFS.map((proc) => (
          <div
            key={proc.key}
            className="rounded-2xl px-4 py-4.5 text-center font-extrabold border-2 shadow-[0_6px_16px_rgba(15,23,42,0.08)] text-xl"
            style={{
              backgroundColor: proc.tint,
              borderColor: proc.accent,
              color: "#0f172a",
            }}
          >
            <span>{proc.title}</span>
          </div>
        ))}

        {rows.map((row, rowIndex) => {
          /*const lineId = row?.PROC_8;*/
          const lineId = typeof row?.PROC_8 === "string" ? row.PROC_8 : null;
          const lineLabel = isLineId(lineId)
            ? String(lineId).trim()
            : String(rowIndex + 1);

          return (
            <div key={`row_${rowIndex}`} className="contents">
              <div className="bg-slate-900 text-slate-50 rounded-xl px-2.5 py-3.5 font-bold text-center tracking-wider flex items-center justify-center min-h-[170px] text-xl">
                라인 {lineLabel}
              </div>
              {PROCESS_DEFS.map((proc) => {
                const cell = row?.[proc.key];
                const cellData = isProcData(cell) ? cell : null;
                return (
                  <GridCell
                    key={`${proc.key}_${rowIndex}`}
                    cell={cellData}
                    proc={proc}
                  />
                );
              })}
            </div>
          );
        })}

        {loading && rows.length === 0 && (
          <div className="col-span-full px-4 py-7 text-center font-semibold text-slate-500">
            데이터를 불러오는 중입니다.
          </div>
        )}

        {!loading && rows.length === 0 && (
          <div className="col-span-full px-4 py-7 text-center font-semibold text-slate-500">
            표시할 공정 데이터가 없습니다.
          </div>
        )}
      </div>
    </div>
  );
}
