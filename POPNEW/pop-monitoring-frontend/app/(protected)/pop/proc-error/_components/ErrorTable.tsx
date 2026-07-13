// app/(protected)/pop/proc-error/_components/ErrorTable.tsx
// 공정이상 목록 테이블 — 미결 우선(경과 내림차순) 정렬은 서버 제공. 행 클릭 → 부서 처리상태 확장.

"use client";

import { useState } from "react";
import type { DashboardRow } from "../_lib/api";
import { agingBadge, deptStatusBadge, stopTypeColor } from "../_lib/ui";

const TH_CLS =
  "sticky top-0 whitespace-nowrap border-b border-[#e9edf3] bg-[#f8fafc] px-2.5 py-2 text-left text-[11px] font-extrabold text-[#5a6b82]";
const TD_CLS = "whitespace-nowrap px-2.5 py-1.5 text-[12px] text-[#33415c]";

function DeptDetail({ row }: { row: DashboardRow }) {
  if (row.depts.length === 0) {
    return (
      <p className="px-3 py-2 text-[11.5px] text-[#98a3b3]">
        관련부서 기록 없음
      </p>
    );
  }
  return (
    <div className="flex flex-wrap gap-x-6 gap-y-1 px-3 py-2">
      {row.depts.map((d) => {
        const badge = deptStatusBadge(d);
        return (
          <span key={d.deptSeq} className="flex items-center gap-1.5 text-[11.5px]">
            <span className="font-semibold text-[#44546b]">{d.deptName}</span>
            <span className={`rounded-full px-1.5 py-0.5 text-[10.5px] font-bold ${badge.cls}`}>
              {badge.label}
            </span>
            {d.receivedDate ? <span className="text-[#98a3b3]">접수 {d.receivedDate}</span> : null}
            {d.completionDueDate ? (
              <span className="text-[#98a3b3]">예정 {d.completionDueDate}</span>
            ) : null}
            {d.closedDate ? <span className="text-[#98a3b3]">종결 {d.closedDate}</span> : null}
          </span>
        );
      })}
    </div>
  );
}

export function ErrorTable({ rows }: { rows: DashboardRow[] }) {
  const [openSeq, setOpenSeq] = useState<number | null>(null);

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className={TH_CLS}>발생일</th>
            <th className={TH_CLS}>경과</th>
            <th className={TH_CLS}>사업장</th>
            <th className={TH_CLS}>기종 / 호기</th>
            <th className={TH_CLS}>공정흐름 → 공정</th>
            <th className={TH_CLS}>유형</th>
            <th className={TH_CLS}>내용</th>
            <th className={TH_CLS}>작업자</th>
            <th className={TH_CLS}>관련부서</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const badge = agingBadge(r.agingDays);
            const opened = openSeq === r.procStopSeq;
            return (
              <FragmentRow
                key={r.procStopSeq}
                row={r}
                badge={badge}
                opened={opened}
                onToggle={() => setOpenSeq(opened ? null : r.procStopSeq)}
              />
            );
          })}
          {rows.length === 0 ? (
            <tr>
              <td colSpan={9} className="px-3 py-6 text-center text-[12px] text-[#98a3b3]">
                조건에 해당하는 공정이상이 없습니다
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

function FragmentRow({
  row: r,
  badge,
  opened,
  onToggle,
}: {
  row: DashboardRow;
  badge: { cls: string; label: string };
  opened: boolean;
  onToggle: () => void;
}) {
  return (
    <>
      <tr
        onClick={onToggle}
        className={`cursor-pointer border-b border-[#f0f3f7] transition hover:bg-[#f7f9fc] ${
          opened ? "bg-[#f3f7ff]" : ""
        }`}
      >
        <td className={TD_CLS}>
          {r.stopDate ?? "-"}
          <span className="ml-1 text-[10.5px] text-[#98a3b3]">{r.stopTime}</span>
        </td>
        <td className={TD_CLS}>
          {r.isClosed ? (
            <span className="rounded-full bg-[#eafaf0] px-1.5 py-0.5 text-[10.5px] font-bold text-[#1f8a3b]">
              종결
            </span>
          ) : (
            <span className={`rounded-full px-1.5 py-0.5 text-[10.5px] font-bold ${badge.cls}`}>
              {badge.label}
            </span>
          )}
        </td>
        <td className={TD_CLS}>
          {r.factUnit === -1 ? (
            <span className="rounded-full bg-[#eef2f8] px-1.5 py-0.5 text-[10.5px] font-bold text-[#5a6b82]">
              미연결
            </span>
          ) : (
            r.factUnitName
          )}
        </td>
        <td className={TD_CLS}>
          {r.modelName || "-"}
          {r.serialNo ? <span className="text-[#98a3b3]"> / {r.serialNo}</span> : null}
        </td>
        <td className={TD_CLS}>
          {r.procTypeName || "-"}
          {r.procName ? <span className="text-[#98a3b3]"> → {r.procName}</span> : null}
        </td>
        <td className={TD_CLS}>
          <span
            className="mr-1 inline-block h-2 w-2 rounded-full align-middle"
            style={{ background: stopTypeColor(r.stopType) }}
          />
          {r.stopTypeName}
        </td>
        <td className="max-w-[260px] truncate px-2.5 py-1.5 text-[12px] text-[#33415c]" title={r.stopRemark}>
          {r.stopRemark || "-"}
        </td>
        <td className={TD_CLS}>{r.empName || "-"}</td>
        <td className={TD_CLS}>
          <span className="rounded-full bg-[#eef4ff] px-1.5 py-0.5 text-[10.5px] font-bold text-[#2456c7]">
            {r.depts.length}
          </span>
        </td>
      </tr>
      {opened ? (
        <tr className="border-b border-[#f0f3f7] bg-[#fbfcfe]">
          <td colSpan={9}>
            <DeptDetail row={r} />
          </td>
        </tr>
      ) : null}
    </>
  );
}
