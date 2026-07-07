// app/(protected)/pop/proc-flow-manage/_components/EntryGrid.tsx
// 실적입력(SS2) — 지연사유/비고/완료일자/완료여부 4컬럼 인라인 편집 +
// 행별 완료/해제 토글 버튼(원화면 Check 버튼) + 삭제 선택 체크박스.
// Lua 규칙: CompleteYN=1 행 배경 #DFFFE5, 버튼 라벨 완료↔해제 (스펙 §1.5-B).

"use client";

import type { EntryPatch, EntryRow } from "../_lib/api";
import { entryKey, formatYmd, inputToYmd, nstr, ymdToInput } from "../_lib/api";

const TH =
  "sticky top-0 z-10 border border-[#aab4c0] bg-[#dce7f3] px-1.5 py-1 text-center text-[12px] font-bold text-[#1b2430]";
const TD = "border border-[#c3c9d1] px-1 py-0.5 text-[12px]";
const IN =
  "h-[22px] w-full border border-[#c3c9d1] bg-white px-1 text-[12px] outline-none focus:border-[#2e6da4] disabled:bg-transparent disabled:border-transparent";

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
          <th className={TH} style={{ width: 28 }}>선택</th>
          <th className={TH} style={{ minWidth: 80 }}>기종코드</th>
          <th className={TH} style={{ minWidth: 80 }}>기종</th>
          <th className={TH} style={{ minWidth: 46 }}>호기</th>
          <th className={TH} style={{ minWidth: 150 }}>공정흐름</th>
          <th className={TH} style={{ minWidth: 90 }}>계획일자</th>
          <th className={TH} style={{ minWidth: 110 }}>완료일자</th>
          <th className={TH} style={{ minWidth: 110 }}>지연사유</th>
          <th className={TH} style={{ minWidth: 110 }}>비고</th>
          <th className={TH} style={{ minWidth: 42 }}>완료</th>
          <th className={TH} style={{ minWidth: 56 }}>처리</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const key = entryKey(r);
          const patch = patches.get(key);
          const completeYN = patch?.completeYN ?? (nstr(r.CompleteYN) === "1" ? "1" : "0");
          const completeDate = patch?.completeDate ?? nstr(r.CompleteDate);
          const workingIssue = patch?.workingIssue ?? nstr(r.WorkingIssue);
          const remark = patch?.remark ?? nstr(r.Remark);
          const dirty = patch !== undefined;
          const bg = completeYN === "1" ? "#DFFFE5" : "#FFFFFF";
          return (
            <tr key={key} style={{ backgroundColor: bg }}>
              <td className={`${TD} text-center`}>
                <input
                  type="checkbox"
                  checked={selectedKeys.has(key)}
                  onChange={() => onToggleSelect(key)}
                  disabled={!writeEnabled || busy}
                />
              </td>
              <td className={`${TD} text-left ${dirty ? "border-l-2 border-l-[#e67e22]" : ""}`}>
                {nstr(r.ItemNo)}
              </td>
              <td className={`${TD} text-left`}>{nstr(r.ModelName)}</td>
              <td className={`${TD} text-center`}>{nstr(r.SerialNo)}</td>
              <td className={`${TD} text-left`}>{nstr(r.ProcTypeName)}</td>
              <td className={`${TD} text-center`}>{formatYmd(r.PlannedDate)}</td>
              <td className={TD}>
                <input
                  type="date"
                  value={ymdToInput(completeDate)}
                  onChange={(e) =>
                    onPatch(key, { completeDate: inputToYmd(e.target.value) })
                  }
                  disabled={!writeEnabled || busy}
                  className={IN}
                />
              </td>
              <td className={TD}>
                <input
                  value={workingIssue}
                  onChange={(e) => onPatch(key, { workingIssue: e.target.value })}
                  disabled={!writeEnabled || busy}
                  className={IN}
                />
              </td>
              <td className={TD}>
                <input
                  value={remark}
                  onChange={(e) => onPatch(key, { remark: e.target.value })}
                  disabled={!writeEnabled || busy}
                  className={IN}
                />
              </td>
              <td className={`${TD} text-center`}>
                <input
                  type="checkbox"
                  checked={completeYN === "1"}
                  onChange={(e) =>
                    onPatch(key, { completeYN: e.target.checked ? "1" : "0" })
                  }
                  disabled={!writeEnabled || busy}
                />
              </td>
              <td className={`${TD} text-center`}>
                {/* 원화면 Check 버튼: 라벨 = CompleteYN=1 ? 해제 : 완료 (원행 기준 토글) */}
                <button
                  type="button"
                  onClick={() => onToggleComplete(r)}
                  disabled={!writeEnabled || busy}
                  className="h-[22px] border border-[#8d949e] bg-gradient-to-b from-white to-[#dfe3e8] px-2 text-[11px] font-bold hover:to-[#cfd6de] disabled:opacity-50"
                >
                  {nstr(r.CompleteYN) === "1" ? "해제" : "완료"}
                </button>
              </td>
            </tr>
          );
        })}
        {!isLoading && rows.length === 0 ? (
          <tr>
            <td colSpan={11} className="p-3 text-center text-[12px] text-[#8a93a0]">
              생산계획 행을 선택하면 실적입력이 조회됩니다
            </td>
          </tr>
        ) : null}
      </tbody>
    </table>
  );
}
