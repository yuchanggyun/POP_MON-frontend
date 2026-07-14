// app/(protected)/monit/waiting/_components/FilterBar.tsx
"use client";

import { BU_OPTIONS, type DivisionFilter } from "../_lib/types";

const DIVISION_OPTIONS: readonly { value: DivisionFilter; label: string }[] = [
  { value: "all", label: "전체" },
  { value: "fab", label: "제관" },
  { value: "asm", label: "조립" },
];

const selectClass =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-[14px] font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-400/60";

/** 조회조건 바 — 사업부/부문 선택 + 조회 버튼 (수동 조회 화면) */
export default function FilterBar({
  factUnit,
  division,
  loading,
  onFactUnitChange,
  onDivisionChange,
  onSearch,
}: {
  factUnit: number;
  division: DivisionFilter;
  loading: boolean;
  onFactUnitChange: (value: number) => void;
  onDivisionChange: (value: DivisionFilter) => void;
  onSearch: () => void;
}) {
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
      <span className="text-[15px] font-extrabold text-slate-900">
        ❖ 공정별 작업대기 현황
      </span>

      <label className="flex items-center gap-2 text-[13px] font-bold text-slate-600">
        사업부
        <select
          className={selectClass}
          value={factUnit}
          onChange={(e) => onFactUnitChange(Number(e.target.value))}
        >
          {BU_OPTIONS.map((bu) => (
            <option key={bu.factUnit} value={bu.factUnit}>
              {bu.label}
            </option>
          ))}
        </select>
      </label>

      <label className="flex items-center gap-2 text-[13px] font-bold text-slate-600">
        제관/조립
        <select
          className={selectClass}
          value={division}
          onChange={(e) => onDivisionChange(e.target.value as DivisionFilter)}
        >
          {DIVISION_OPTIONS.map((d) => (
            <option key={d.value} value={d.value}>
              {d.label}
            </option>
          ))}
        </select>
      </label>

      <button
        type="button"
        onClick={onSearch}
        disabled={loading}
        className="ml-auto rounded-lg bg-blue-600 px-5 py-2 text-[14px] font-bold text-white shadow hover:bg-blue-700 disabled:opacity-50"
      >
        {loading ? "조회 중…" : "조회"}
      </button>
    </div>
  );
}
