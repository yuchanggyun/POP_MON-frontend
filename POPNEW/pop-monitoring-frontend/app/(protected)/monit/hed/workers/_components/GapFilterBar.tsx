// app/(protected)/monit/hed/workers/_components/GapFilterBar.tsx
"use client";

import { BU_OPTIONS } from "../_lib/constants";
import type { BuKey } from "../_lib/types";

interface Props {
  bu: BuKey;
  date: string; // YYYYMMDD
  maxDate: string; // YYYYMMDD (오늘)
  loading: boolean;
  onBu: (v: BuKey) => void;
  onDate: (v: string) => void;
  onSearch: () => void;
}

const toInputValue = (ymd: string): string =>
  ymd.length === 8 ? `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}` : "";
const fromInputValue = (v: string): string => v.replaceAll("-", "");

const inputCls =
  "h-9 rounded-md border border-line bg-white px-2 text-sm text-ink shadow-sm";

export default function GapFilterBar({
  bu,
  date,
  maxDate,
  loading,
  onBu,
  onDate,
  onSearch,
}: Props) {
  return (
    <div className="flex flex-wrap items-end gap-4 rounded-xl border border-line bg-surface px-4 py-3 shadow-sm">
      <label className="flex flex-col gap-1 text-xs text-ink-muted">
        사업부
        <select value={bu} onChange={(e) => onBu(e.target.value as BuKey)} className={inputCls}>
          {BU_OPTIONS.map((o) => (
            <option key={o.key} value={o.key}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs text-ink-muted">
        생산일자
        <input
          type="date"
          value={toInputValue(date)}
          max={toInputValue(maxDate)}
          onChange={(e) => onDate(fromInputValue(e.target.value))}
          className={inputCls}
        />
      </label>
      <button
        type="button"
        onClick={onSearch}
        disabled={loading}
        className="h-9 rounded-md bg-brand px-6 text-sm font-bold text-white hover:bg-brand-strong disabled:opacity-50"
      >
        {loading ? "조회 중…" : "조회"}
      </button>
      <span className="pb-2 text-[11px] text-ink-faint">정규 근무 8:30(510분) 기준</span>
    </div>
  );
}
