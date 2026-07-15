"use client";
import { BTN_PRI, CARD_CLS } from "../_lib/ui";
import type { Filters } from "../_lib/api";

const SEL_CLS =
  "rounded-lg border border-[#dbe2ec] bg-white px-2.5 py-1.5 text-[12px] font-bold text-[#44546b]";

interface Props {
  filters: Filters;
  factUnit: number;
  modelSeq: number;
  serialNo: string;
  monthFrom: string;
  monthTo: string;
  loading: boolean;
  onFactUnit: (v: number) => void;
  onModelSeq: (v: number) => void;
  onSerialNo: (v: string) => void;
  onMonthFrom: (v: string) => void;
  onMonthTo: (v: string) => void;
  onSearch: () => void;
}

export default function FilterBar(p: Props) {
  return (
    <div className={`${CARD_CLS} flex flex-wrap items-center gap-2 px-3.5 py-2.5`}>
      <label className="text-[11.5px] font-bold text-[#8a93a3]">사업부</label>
      <select
        className={SEL_CLS}
        value={p.factUnit}
        onChange={(e) => p.onFactUnit(Number(e.target.value))}
      >
        {p.filters.factUnits.map((f) => (
          <option key={f.factUnit} value={f.factUnit}>
            {f.factUnitName}
          </option>
        ))}
      </select>
      <label className="text-[11.5px] font-bold text-[#8a93a3]">기종</label>
      <select
        className={SEL_CLS}
        value={p.modelSeq}
        onChange={(e) => p.onModelSeq(Number(e.target.value))}
      >
        <option value={0}>전체</option>
        {p.filters.models.map((m) => (
          <option key={m.modelSeq} value={m.modelSeq}>
            {m.modelName}
          </option>
        ))}
      </select>
      <label className="text-[11.5px] font-bold text-[#8a93a3]">호기</label>
      <input
        className={`${SEL_CLS} w-24`}
        value={p.serialNo}
        placeholder="호기번호"
        onChange={(e) => p.onSerialNo(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && p.onSearch()}
      />
      <label className="text-[11.5px] font-bold text-[#8a93a3]">작업월</label>
      <input
        type="month"
        className={SEL_CLS}
        value={p.monthFrom}
        max={p.monthTo || undefined}
        aria-label="작업월 From"
        onChange={(e) => p.onMonthFrom(e.target.value)}
      />
      <span className="text-[11.5px] font-bold text-[#8a93a3]">~</span>
      <input
        type="month"
        className={SEL_CLS}
        value={p.monthTo}
        min={p.monthFrom || undefined}
        aria-label="작업월 To"
        onChange={(e) => p.onMonthTo(e.target.value)}
      />
      <button className={`${BTN_PRI} ml-auto`} disabled={p.loading} onClick={p.onSearch}>
        {p.loading ? "조회 중…" : "조회"}
      </button>
    </div>
  );
}
