// app/(protected)/pop/proc-flow-status/_components/FilterBar.tsx
// 조회조건 바 — 생산사업장 세그먼트 + 사양구조/기종 SearchSelect + 호기 + 조회 버튼. A안.
// 조회 전용(쓰기 없음). 상태는 상위(Client)가 소유 — 본 컴포넌트는 표시·콜백만.

"use client";

import { SearchSelect } from "../../_shared/SearchSelect";
import type { FactUnitRow, LookupItem } from "../../_shared/procFlowApi";
import { BTN_PRI } from "../_lib/ui";

const LB = "shrink-0 text-[12px] font-bold text-[#5a6b82]";

export function FilterBar({
  factUnits,
  factUnit,
  onFactUnit,
  specs,
  specSeq,
  onSpec,
  models,
  modelSeq,
  onModel,
  serialInput,
  onSerialInput,
  onQuery,
  lookupsError,
  fetching,
}: {
  factUnits: FactUnitRow[];
  factUnit: number;
  onFactUnit: (v: number) => void;
  specs: LookupItem[];
  specSeq: number;
  onSpec: (v: number) => void;
  models: LookupItem[];
  modelSeq: number;
  onModel: (v: number) => void;
  serialInput: string;
  onSerialInput: (v: string) => void;
  onQuery: () => void;
  lookupsError: boolean;
  fetching: boolean;
}) {
  return (
    <section className="flex shrink-0 flex-wrap items-center gap-2.5 rounded-xl border border-[#e9edf3] bg-white px-3 py-2 shadow-[0_2px_10px_rgba(20,40,80,0.05)]">
      <span className={LB}>생산사업장</span>
      <span className="flex rounded-lg bg-[#eef2f8] p-0.5">
        {factUnits.map((f) => (
          <button
            key={f.FactUnit}
            type="button"
            onClick={() => onFactUnit(f.FactUnit)}
            className={`rounded-md px-3 py-1.5 text-[12px] transition ${
              f.FactUnit === factUnit
                ? "bg-white font-extrabold text-[#2456c7] shadow-[0_1px_3px_rgba(20,40,80,0.1)]"
                : "font-semibold text-[#5a6b82]"
            }`}
          >
            {f.FactUnitName}
          </button>
        ))}
      </span>

      <span className={LB}>사양구조</span>
      <SearchSelect items={specs} value={specSeq} onChange={onSpec} placeholder="(전체)" disabled={lookupsError} />
      <span className={LB}>기종</span>
      <SearchSelect items={models} value={modelSeq} onChange={onModel} placeholder="(전체)" disabled={lookupsError} />

      <span className={LB}>호기</span>
      <input
        value={serialInput}
        onChange={(e) => onSerialInput(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && onQuery()}
        placeholder="예: 1094"
        className="h-[30px] w-[90px] rounded-lg border border-[#dbe2ec] bg-white px-2.5 text-[12px] text-[#33415c] outline-none focus:border-[#2a63d6]"
      />

      <button type="button" onClick={onQuery} className={BTN_PRI}>조회</button>

      <span className="ml-auto text-[11px] text-[#98a3b3]">
        최근 1년 실적 기준{fetching ? " · 조회 중…" : ""}
        {lookupsError ? " · 목록 조회 실패(사업장/호기만으로 조회 가능)" : ""}
      </span>
    </section>
  );
}
