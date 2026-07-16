// app/(protected)/pop/proc-flow-status/Client.tsx
// POP 공정흐름별 완료확인_evdm (PgmSeq 2003810→2003812) 독립 웹 페이지 — A안 소프트 카드 대시보드.
// 스펙: docs/superpowers/specs/2026-07-07-pop-proc-flow-status-web-design.md
// 조회조건: 생산사업장(필수, 기본 CPT=2) / 사양구조 / 기종(캐스케이드) / 호기 / 조회월 범위.
// 조회월은 원본 SP 필터가 사문화라 _WEB 포크로 살렸다. 비우면 최근 1년 = 종전 동작 (스펙 §7).
// 디자인은 proc-flow-manage 화면과 통일 (화면 전용 fork 컴포넌트 사용).

"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  fetchFactUnits,
  fetchProcFlowLookups,
  fetchProcTypeStatus,
} from "../_shared/procFlowApi";
import { FilterBar } from "./_components/FilterBar";
import { StatusCrossTab } from "./_components/StatusCrossTab";
import {
  CARD_CLS,
  CARD_HD_CLS,
  CARD_TITLE_CLS,
  CARD_SUB_CLS,
  CARD_CNT_CLS,
  BTN_SEC,
} from "./_lib/ui";

const DEFAULT_FACT_UNIT_CPT = 2; // 원화면 기본 생산사업장 CPT (스펙 §0)

/** <input type="month">의 'YYYY-MM' → SP DataBlock1의 'YYYYMM'. 빈값은 빈값(=최근 1년) */
const toYmParam = (v: string) => v.replace("-", "");

export default function ProcFlowStatusClient() {
  // ?apiBase= 진단용 오버라이드 (jegwan 관용구)
  const [apiBase] = useState<string | null>(() =>
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("apiBase")
      : null,
  );

  /* ---------- 조회조건 (draft) ---------- */
  const [factUnit, setFactUnit] = useState(DEFAULT_FACT_UNIT_CPT);
  const [specSeq, setSpecSeq] = useState(0);
  const [modelSeq, setModelSeq] = useState(0);
  const [serialInput, setSerialInput] = useState("");
  // 조회월 범위 ('YYYY-MM'). 기본은 비움 = 최근 1년 (기존 동작 유지)
  const [fromYm, setFromYm] = useState("");
  const [toYm, setToYm] = useState("");

  // 역전 범위는 서버도 400으로 막지만, 조회 전에 UI에서 먼저 알린다
  const rangeInvalid = Boolean(fromYm && toYm && fromYm > toYm);

  // 조회 버튼으로 확정된 파라미터만 크로스탭에 반영 (원화면 Qry 버튼 동작)
  const [committed, setCommitted] = useState({
    factUnit: DEFAULT_FACT_UNIT_CPT,
    specSeq: 0,
    modelSeq: 0,
    serialNo: "",
    fromYm: "",
    toYm: "",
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

  const runQuery = () => {
    if (rangeInvalid) return;
    setCommitted({
      factUnit,
      specSeq,
      modelSeq,
      serialNo: serialInput.trim(),
      fromYm: toYmParam(fromYm),
      toYm: toYmParam(toYm),
    });
  };

  return (
    <div className="flex h-screen flex-col gap-2.5 bg-[#F5F7FA] p-2.5">
      <header className="flex shrink-0 items-center gap-3 rounded-xl border border-[#e9edf3] bg-white px-4 py-3 shadow-[0_2px_10px_rgba(20,40,80,0.05)]">
        <span className="h-5 w-1 rounded bg-gradient-to-b from-[#3b82f6] to-[#2456c7]" />
        <h1 className="text-[15px] font-extrabold text-[#1b2942]">
          POP 공정흐름별 완료확인
        </h1>
      </header>

      <FilterBar
        factUnits={factUnits.data ?? []}
        factUnit={factUnit}
        onFactUnit={setFactUnit}
        specs={specs}
        specSeq={specSeq}
        onSpec={setSpecSeq}
        models={models}
        modelSeq={modelSeq}
        onModel={setModelSeq}
        serialInput={serialInput}
        onSerialInput={setSerialInput}
        fromYm={fromYm}
        onFromYm={setFromYm}
        toYm={toYm}
        onToYm={setToYm}
        rangeInvalid={rangeInvalid}
        onQuery={runQuery}
        lookupsError={lookups.isError}
        fetching={status.isFetching}
      />

      <section className={`${CARD_CLS} flex min-h-0 flex-1 flex-col`}>
        <div className={CARD_HD_CLS}>
          <h2 className={CARD_TITLE_CLS}>진행현황</h2>
          <span className={CARD_CNT_CLS}>{data.rows.length}</span>
          <span className={CARD_SUB_CLS}>
            호기 {data.rows.length} · 공정흐름 {data.columns.length}단계
          </span>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          <StatusCrossTab
            data={data}
            isLoading={status.isLoading}
            isError={status.isError}
          />
          {status.isError ? (
            <div className="p-3">
              <button
                type="button"
                onClick={() => void status.refetch()}
                className={BTN_SEC}
              >
                재시도
              </button>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
