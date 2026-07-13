// app/(protected)/monit/hed/workers/_components/FilterBar.tsx
"use client";

import { BU_OPTIONS } from "../_lib/constants";
import type { BuKey } from "../_lib/types";

interface Props {
  bu: BuKey;
  from: string; // YYYYMMDD
  to: string; // YYYYMMDD
  loading: boolean;
  onBu: (v: BuKey) => void;
  onFrom: (v: string) => void;
  onTo: (v: string) => void;
  onSearch: () => void;
}

const toInputValue = (ymd: string): string =>
  ymd.length === 8 ? `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}` : "";
const fromInputValue = (v: string): string => v.replaceAll("-", "");

const inputCls =
  "h-9 rounded-md border border-slate-600 bg-[#0d1a2e] px-2 text-sm text-slate-100";

export default function FilterBar({ bu, from, to, loading, onBu, onFrom, onTo, onSearch }: Props) {
  return (
    <div className="flex flex-wrap items-end gap-4 rounded-xl border border-slate-700/60 bg-[#152238] px-4 py-3">
      <label className="flex flex-col gap-1 text-xs text-slate-400">
        사업부
        <select value={bu} onChange={(e) => onBu(e.target.value as BuKey)} className={inputCls}>
          {BU_OPTIONS.map((o) => (
            <option key={o.key} value={o.key}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs text-slate-400">
        생산일자 (시작)
        <input
          type="date"
          value={toInputValue(from)}
          onChange={(e) => onFrom(fromInputValue(e.target.value))}
          className={inputCls}
        />
      </label>
      <label className="flex flex-col gap-1 text-xs text-slate-400">
        생산일자 (종료)
        <input
          type="date"
          value={toInputValue(to)}
          onChange={(e) => onTo(fromInputValue(e.target.value))}
          className={inputCls}
        />
      </label>
      <button
        type="button"
        onClick={onSearch}
        disabled={loading}
        className="h-9 rounded-md bg-sky-600 px-6 text-sm font-bold text-white hover:bg-sky-500 disabled:opacity-50"
      >
        {loading ? "조회 중…" : "조회"}
      </button>
      <span className="pb-2 text-[11px] text-slate-500">기간 최대 92일</span>
    </div>
  );
}
