// app/(protected)/monit/waiting/Client.tsx
"use client";

import { useMemo, useState } from "react";
import TopBar from "../_shared/_components/TopBar";
import type { GridStats } from "../_shared/_lib/types";
import { fetchWaiting } from "./_lib/waitingApi";
import { BU_OPTIONS, type DivisionFilter, type WaitingData } from "./_lib/types";
import { buildView, computeColumnSpans } from "./_lib/view";
import FilterBar from "./_components/FilterBar";
import LocationColumn from "./_components/LocationColumn";
import FossilSummaryBar from "./_components/FossilSummaryBar";

/** 조회 화면 — 작업자/공수 스탯 없음 (CP/AT waiting 관용구) */
const EMPTY_STATS: GridStats = {
  totalWorkers: 0,
  totalHours: 0,
  activeProcs: 0,
  standardManHours: 0,
  workerHoursArray: [],
};

/** 부문 그룹 어센트 (제관/조립/기타 — 시각 구분용 고정 팔레트) */
const GROUP_ACCENTS: Record<string, string> = {
  fab: "#B7791F",
  asm: "#2B6CB0",
  unknown: "#6B7280",
};

/**
 * /monit/waiting — 공정별 작업대기 현황 조회 (스펙 2026-07-13):
 * 사업부(CP/FE/AT)×부문(제관/조립) 수동 조회. 자동 폴링 없음 — TV가 아닌
 * 조회 화면. 카드=대기(미진행/부분진행) 호기, 뱃지 5/10/30 정체 단계.
 *
 * ⚠ TopBar의 status prop 타입은 GridStatus="live"|"updating"|"paused"
 * (cp/_lib/types.ts 실측 — "ok"/"error" 리터럴 아님). 이 화면은 자동 폴링이
 * 없어 "paused" 상태 개념이 없으므로 조회 중=updating, 그 외=live로 매핑한다.
 * 에러 표시는 TopBar의 별도 error prop(빨간 배너)이 전담한다.
 */
export default function MonitWaitingClient() {
  const [factUnit, setFactUnit] = useState<number>(BU_OPTIONS[0].factUnit);
  const [division, setDivision] = useState<DivisionFilter>("all");
  const [data, setData] = useState<WaitingData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>("-");

  const search = async (target: number = factUnit) => {
    // 동시 조회 가드 — FU3 ~26초 응답 중 TopBar 새로고침 등으로 재조회하면
    // 늦게 도착한 이전 요청이 화면을 덮는 last-write-wins 경쟁 차단
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const next = await fetchWaiting(target);
      setData(next);
      setLastUpdated(new Date().toLocaleTimeString("ko-KR", { hour12: false }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  const view = useMemo(
    () => (data ? buildView(data, division) : null),
    [data, division],
  );

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#F6F8FB] text-slate-900">
      <TopBar
        stats={EMPTY_STATS}
        status={loading ? "updating" : "live"}
        lastUpdated={lastUpdated}
        error={error}
        onRefresh={() => void search()}
        title="공정별 작업대기 현황"
        subtitle="사업부 공용 조회"
        hideStats
      />

      <main className="flex min-h-0 flex-1 flex-col gap-3 px-5 pt-3 pb-3">
        <FilterBar
          factUnit={factUnit}
          division={division}
          loading={loading}
          onFactUnitChange={setFactUnit}
          onDivisionChange={setDivision}
          onSearch={() => void search()}
        />

        {!data && !loading && !error && (
          <div className="px-5 py-16 text-center text-[15px] font-semibold text-slate-400">
            사업부를 선택하고 [조회]를 눌러주세요
          </div>
        )}

        {/* 에러 배너는 TopBar의 error prop이 전담 (중복 표시 방지) */}

        {view && (
          <>
            {/* 레이아웃 개편 2026-07-14: 부문 행은 flex-1 균등 높이(조립·기타
                위아래 같은 높이), 행 내부는 공용 칸 그리드(기본 7칸) — 위치별
                span은 대기 건수 비례(computeColumnSpans)로 나눠 상단 조립도
                하단과 같은 칸 폭을 공유하고 카드가 다열로 흐른다 */}
            {view.groups.map((group) => {
              const spans = computeColumnSpans(
                group.sections.map((s) => s.cards.length),
                7,
              );
              const gridCols = spans.reduce((s, n) => s + n, 0);
              return (
                <section
                  key={group.key}
                  className="flex min-h-0 flex-1 basis-0 flex-col gap-2"
                >
                  <h2 className="flex shrink-0 items-center gap-2 text-[14px] font-extrabold text-slate-700">
                    <span
                      className="h-4 w-1.5 rounded-full"
                      style={{ background: GROUP_ACCENTS[group.key] }}
                      aria-hidden="true"
                    />
                    {group.label}
                  </h2>
                  <div
                    className="grid min-h-0 flex-1 gap-3"
                    style={{
                      gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))`,
                    }}
                  >
                    {group.sections.map((section, i) => (
                      <LocationColumn
                        key={section.procLocSeq}
                        title={section.procLocName}
                        cards={section.cards}
                        accent={GROUP_ACCENTS[group.key]}
                        span={spans[i]}
                      />
                    ))}
                  </div>
                </section>
              );
            })}

            {view.groups.length === 0 && (
              <div className="px-5 py-10 text-center text-[15px] font-semibold text-slate-400">
                해당 부문 대기 데이터가 없습니다
              </div>
            )}

            {view.unmatched.length > 0 && (
              <section className="flex max-h-[220px] min-h-0 shrink-0 flex-col gap-2">
                <h2 className="text-[14px] font-extrabold text-slate-500">
                  위치 미지정 (보존 {view.unmatched.length}건)
                </h2>
                <div className="flex min-h-0 gap-3 overflow-x-auto pb-1">
                  <LocationColumn
                    title="위치 미매칭"
                    cards={view.unmatched}
                    accent="#94A3B8"
                  />
                </div>
              </section>
            )}

            {/* key=조회된 factUnit — 사업부 전환 시 리마운트로 내부
                rows/open/error 초기화(이전 사업부 fossil 목록 잔존 방지).
                prop도 select 상태(factUnit)가 아닌 조회된 data 기준으로
                전달해 요약/목록 사업부 불일치를 차단 */}
            {data && (
              <FossilSummaryBar
                key={data.factUnit}
                carryover={data.carryover}
                factUnit={data.factUnit}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
