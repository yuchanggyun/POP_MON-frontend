// app/(protected)/pop/proc-flow-manage/_components/EntryGrid.tsx
// 실적입력(SS2) — 4컬럼 인라인 편집 + 완료/해제 토글 + 삭제선택. A안 soft 리스타일.
// 완료행 옅은 녹색(#f2fbf5), 커스텀 체크, 처리=pill(해제 녹색톤/완료 회색톤·원행 기준).
// 컬럼·핸들러·prop 시그니처는 기존과 동일(동작 불변).

"use client";

import type { EntryPatch, EntryRow } from "../_lib/api";
import { entryKey, formatYmd, inputToYmd, nstr, ymdToInput } from "../_lib/api";

const TH =
  "sticky top-0 z-10 bg-[#fafbfd] px-1.5 py-2 text-left text-[11.5px] font-bold text-[#6b7a90] border-b border-[#eef1f5]";
const TD = "border-b border-[#f4f6f9] px-1.5 py-1.5 text-[12.5px] text-[#33415c]";
const IN =
  "h-[26px] w-full rounded-md border border-[#dce3ec] bg-white px-1.5 text-[12px] text-[#44546b] outline-none focus:border-[#2a63d6] disabled:border-transparent disabled:bg-transparent";

export function EntryGrid({
  rows,
  patches,
  onPatch,
  selectedKeys,
  onToggleSelect,
  onToggleComplete,
  writeEnabled,
  busy,
  isLoading,
}: {
  rows: EntryRow[];
  patches: Map<string, EntryPatch>;
  onPatch: (key: string, patch: EntryPatch) => void;
  selectedKeys: Set<string>;
  onToggleSelect: (key: string) => void;
  onToggleComplete: (row: EntryRow) => void;
  writeEnabled: boolean;
  busy: boolean;
  isLoading: boolean;
}) {
  return (
    <table className="w-full border-collapse whitespace-nowrap">
      <thead>
        <tr>
          <th className={TH} style={{ width: 30, textAlign: "center" }}>선택</th>
          <th className={TH} style={{ minWidth: 176 }}>공정흐름</th>
          <th className={TH} style={{ minWidth: 86, textAlign: "center" }}>계획일자</th>
          <th className={TH} style={{ minWidth: 110 }}>완료일자</th>
          <th className={TH} style={{ minWidth: 90 }}>지연사유</th>
          <th className={TH} style={{ minWidth: 90 }}>비고</th>
          <th className={TH} style={{ minWidth: 44, textAlign: "center" }}>완료</th>
          <th className={TH} style={{ minWidth: 58, textAlign: "center" }}>처리</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const key = entryKey(r);
          const patch = patches.get(key);
          const completeYN =
            patch?.completeYN ?? (nstr(r.CompleteYN) === "1" ? "1" : "0");
          const completeDate = patch?.completeDate ?? nstr(r.CompleteDate);
          const workingIssue = patch?.workingIssue ?? nstr(r.WorkingIssue);
          const remark = patch?.remark ?? nstr(r.Remark);
          const dirty = patch !== undefined;
          const done = completeYN === "1";
          const disabled = !writeEnabled || busy;
          return (
            <tr key={key} style={{ backgroundColor: done ? "#f2fbf5" : "#ffffff" }}>
              <td className={`${TD} text-center`}>
                <input
                  type="checkbox"
                  className="accent-[#2a63d6]"
                  checked={selectedKeys.has(key)}
                  onChange={() => onToggleSelect(key)}
                  disabled={disabled}
                />
              </td>
              <td
                className={`${TD} font-bold text-[#2a3a55]`}
                style={dirty ? { boxShadow: "inset 3px 0 0 #e67e22" } : undefined}
              >
                {nstr(r.ProcTypeName)}
              </td>
              <td className={`${TD} text-center text-[#66748a]`}>
                {formatYmd(r.PlannedDate)}
              </td>
              <td className={TD}>
                <input
                  type="date"
                  value={ymdToInput(completeDate)}
                  onChange={(e) =>
                    onPatch(key, { completeDate: inputToYmd(e.target.value) })
                  }
                  disabled={disabled}
                  className={IN}
                />
              </td>
              <td className={TD}>
                <input
                  value={workingIssue}
                  onChange={(e) => onPatch(key, { workingIssue: e.target.value })}
                  disabled={disabled}
                  className={IN}
                />
              </td>
              <td className={TD}>
                <input
                  value={remark}
                  onChange={(e) => onPatch(key, { remark: e.target.value })}
                  disabled={disabled}
                  className={IN}
                />
              </td>
              <td className={`${TD} text-center`}>
                <input
                  type="checkbox"
                  className="accent-[#2ea24a]"
                  checked={done}
                  onChange={(e) =>
                    onPatch(key, { completeYN: e.target.checked ? "1" : "0" })
                  }
                  disabled={disabled}
                />
              </td>
              <td className={`${TD} text-center`}>
                {/* 처리 버튼: 라벨 = 원행 CompleteYN=1 ? 해제 : 완료 (원행 기준 토글) */}
                <button
                  type="button"
                  onClick={() => onToggleComplete(r)}
                  disabled={disabled}
                  className={`rounded-md px-2.5 py-1 text-[10.5px] font-extrabold disabled:opacity-50 ${
                    nstr(r.CompleteYN) === "1"
                      ? "border border-[#b9e6c9] bg-[#eafaf0] text-[#1f8a3b]"
                      : "border border-[#d7dee8] bg-white text-[#5a6b82]"
                  }`}
                >
                  {nstr(r.CompleteYN) === "1" ? "해제" : "완료"}
                </button>
              </td>
            </tr>
          );
        })}
        {!isLoading && rows.length === 0 ? (
          <tr>
            <td colSpan={8} className="p-3 text-center text-[12px] text-[#8a93a0]">
              생산계획 행을 선택하면 실적입력이 조회됩니다
            </td>
          </tr>
        ) : null}
      </tbody>
    </table>
  );
}
