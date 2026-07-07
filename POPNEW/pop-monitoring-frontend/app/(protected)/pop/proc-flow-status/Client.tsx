// app/(protected)/pop/proc-flow-status/Client.tsx
// POP 공정흐름별 완료확인_evdm (PgmSeq 2003812) 독립 웹 페이지.
// 스펙: docs/superpowers/specs/2026-07-07-pop-proc-flow-status-web-design.md
// 조회조건: 생산사업장(필수, 기본 CPT=2) / 사양구조 / 기종(캐스케이드) / 호기.
// 지정년월은 SP 필터 사문화로 제외 — "최근 1년 실적 기준" 안내로 대체 (스펙 §0).

"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  fetchFactUnits,
  fetchProcFlowLookups,
  fetchProcTypeStatus,
} from "../_shared/procFlowApi";
import { ProcFlowCrossTab } from "../_shared/ProcFlowCrossTab";
import { SearchSelect } from "../_shared/SearchSelect";

const DEFAULT_FACT_UNIT_CPT = 2; // 원화면 기본 생산사업장 CPT (스펙 §0)

const LABEL_CLS = "shrink-0 text-[13px] font-bold text-[#333c48]";
const BTN_CLS =
  "h-[26px] border border-[#8d949e] bg-gradient-to-b from-white to-[#dfe3e8] px-4 text-[12px] font-bold hover:to-[#cfd6de]";

export default function ProcFlowStatusClient() {
  // ?apiBase= 진단용 오버라이드 (jegwan 관용구)
  const [apiBase] = useState<string | null>(() =>
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("apiBase")
      : null,
  );

  const [factUnit, setFactUnit] = useState(DEFAULT_FACT_UNIT_CPT);
  const [specSeq, setSpecSeq] = useState(0);
  const [modelSeq, setModelSeq] = useState(0);
  const [serialInput, setSerialInput] = useState("");

  // 조회 버튼으로 확정된 파라미터만 크로스탭에 반영 (원화면 Qry 버튼 동작)
  const [committed, setCommitted] = useState({
    factUnit: DEFAULT_FACT_UNIT_CPT,
    specSeq: 0,
    modelSeq: 0,
    serialNo: "",
  });

  const factUnits = useQuery({
    queryKey: ["procFlowFactUnits", apiBase],
    queryFn: () => fetchFactUnits(apiBase),
    staleTime: 10 * 60_000,
    refetchOnWindowFocus: false,
  });

  const lookups = useQuery({
    queryKey: ["procFlowLookups", factUnit, specSeq, apiBase],
    queryFn: () => fetchProcFlowLookups({ factUnit, specSeq }, apiBase),
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
  const specs = lookups.data?.specs ?? [];
  const models = lookups.data?.models ?? [];

  // 캐스케이드: 상위 조건 변경으로 목록이 갱신되면, 목록에 없는 선택은 해제.
  // useEffect 대신 렌더 중 상태 조정(React 공식 권장 패턴, react-hooks/set-state-in-effect 회피).
  const [prevLookupsData, setPrevLookupsData] = useState(lookups.data);
  if (lookups.data !== prevLookupsData) {
    setPrevLookupsData(lookups.data);
    if (
      lookups.data &&
      modelSeq !== 0 &&
      !lookups.data.models.some((m) => m.seq === modelSeq)
    ) {
      setModelSeq(0);
    }
    if (
      lookups.data &&
      specSeq !== 0 &&
      !lookups.data.specs.some((s) => s.seq === specSeq)
    ) {
      setSpecSeq(0);
    }
  }

  const status = useQuery({
    queryKey: ["procFlowStatus", committed, apiBase],
    queryFn: () => fetchProcTypeStatus(committed, apiBase),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
  const data = status.data ?? { columns: [], rows: [], cells: [] };

  const runQuery = () =>
    setCommitted({ factUnit, specSeq, modelSeq, serialNo: serialInput.trim() });

  return (
    <div className="flex h-screen flex-col gap-2 bg-[#f5f5f7] p-2">
      <header className="shrink-0 border border-[#8d949e] bg-[#2e4a6b] px-3 py-1.5">
        <h1 className="text-[15px] font-bold text-white">
          POP 공정흐름별 완료확인
        </h1>
      </header>

      {/* 조회조건 — 원화면 배치 순서: 생산사업장/사양구조/기종/호기 */}
      <section className="flex shrink-0 flex-wrap items-center gap-2 border border-[#b6bcc4] bg-white px-2 py-1.5">
        <span className={`${LABEL_CLS} text-[#c22]`}>생산사업장</span>
        <select
          value={factUnit}
          onChange={(e) => setFactUnit(Number(e.target.value))}
          className="h-[26px] w-[110px] border border-[#9aa3ae] bg-[#eaf3fb] px-1 text-[13px] outline-none"
        >
          {(factUnits.data ?? []).map((f) => (
            <option key={f.FactUnit} value={f.FactUnit}>
              {f.FactUnitName}
            </option>
          ))}
        </select>

        <span className={LABEL_CLS}>사양구조</span>
        <SearchSelect
          items={specs}
          value={specSeq}
          onChange={setSpecSeq}
          placeholder="(전체)"
          disabled={lookups.isError}
        />

        <span className={LABEL_CLS}>기종</span>
        <SearchSelect
          items={models}
          value={modelSeq}
          onChange={setModelSeq}
          placeholder="(전체)"
          disabled={lookups.isError}
        />

        <span className={LABEL_CLS}>호기</span>
        <input
          value={serialInput}
          onChange={(e) => setSerialInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && runQuery()}
          className="h-[26px] w-[110px] border border-[#9aa3ae] bg-white px-1.5 text-[13px] outline-none"
        />

        <button type="button" onClick={runQuery} className={BTN_CLS}>
          조회
        </button>

        <span className="text-[12px] text-[#8a93a0]">
          ※ 최근 1년 실적 기준
          {status.isFetching ? " — 조회 중…" : ""}
          {lookups.isError
            ? " · 목록 조회 실패 — 사업장/호기만으로 조회 가능"
            : ""}
        </span>
      </section>

      <main className="min-h-0 flex-1 overflow-auto border border-[#b6bcc4] bg-white">
        <ProcFlowCrossTab
          data={data}
          isLoading={status.isLoading}
          isError={status.isError}
        />
        {status.isError ? (
          <div className="p-2">
            <button
              type="button"
              onClick={() => void status.refetch()}
              className={BTN_CLS}
            >
              재시도
            </button>
          </div>
        ) : null}
      </main>
    </div>
  );
}
