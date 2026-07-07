"use client";
// POP 공정흐름별 공수집계_evdm (PgmSeq 2003669) 웹 재현 — 조회 전용
// 설계: docs/superpowers/specs/2026-07-07-pop-proctype-work-summary-web-design.md

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  fetchFactUnits,
  fetchModels,
  fetchSpecs,
  fetchSummary,
  type FactUnitRow,
  type ModelRow,
  type SpecRow,
  type SummaryResult,
} from "./_lib/api";
import { HEAT_BUCKETS } from "./_lib/format";
import { SummaryGrid } from "./_components/SummaryGrid";
import { EnhancedGrid, buildGroups } from "./_components/EnhancedGrid";

type ViewMode = "enhanced" | "erp";

/** 원화면 기본 선택: 특장(3) — SP 개발자 테스트 exec 실측 */
const DEFAULT_FACT_UNIT = 3;

const LABEL_CLS = "shrink-0 text-[12px] font-bold";
const INPUT_CLS =
  "h-[26px] rounded-none border border-[#9db6cf] bg-[#eef6fd] px-1.5 text-[12px] text-[#1b2430] outline-none focus:border-[#1e6ad4]";

function currentYearMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export default function ProcTypeWorkClient() {
  const [factUnits, setFactUnits] = useState<FactUnitRow[]>([]);
  const [specs, setSpecs] = useState<SpecRow[]>([]);
  const [models, setModels] = useState<ModelRow[]>([]);

  const [factUnit, setFactUnit] = useState<number>(0);
  const [specSeq, setSpecSeq] = useState<number>(0);
  const [modelSeq, setModelSeq] = useState<number>(0);
  const [serialNo, setSerialNo] = useState<string>("");
  const [yearMonth, setYearMonth] = useState<string>(currentYearMonth()); // 'YYYY-MM'

  const [data, setData] = useState<SummaryResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [queried, setQueried] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 식별 개선 뷰(기본) / ERP 원형 뷰 토글 + 공수 없는 유형 표시 여부
  const [viewMode, setViewMode] = useState<ViewMode>("enhanced");
  const [showEmpty, setShowEmpty] = useState(false);

  const groupStats = useMemo(() => {
    if (!data) return null;
    const groups = buildGroups(data.columns, data.rows);
    const used = groups.filter((g) => g.hasHours).length;
    return { total: groups.length, used, hidden: groups.length - used };
  }, [data]);

  // 생산사업장 콤보 로드 (기본 특장)
  useEffect(() => {
    let cancelled = false;
    fetchFactUnits()
      .then((rows) => {
        if (cancelled) return;
        setFactUnits(rows);
        const preferred =
          rows.find((r) => r.factUnit === DEFAULT_FACT_UNIT) ?? rows[0];
        if (preferred) setFactUnit(preferred.factUnit);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(`생산사업장 조회 실패: ${String(e)}`);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 사업장 확정(초기 로드 포함) → 사양구조 목록 조회 (Lua CodeHelp3 연동 재현)
  useEffect(() => {
    if (factUnit <= 0) return;
    let cancelled = false;
    fetchSpecs(factUnit)
      .then((rows) => {
        if (!cancelled) setSpecs(rows);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(`사양구조 조회 실패: ${String(e)}`);
      });
    return () => {
      cancelled = true;
    };
  }, [factUnit]);

  // 사양구조 확정 → 기종 목록 조회 (Lua CodeHelp1: FactUnit|SpecSeq — SpecSeq 필수)
  useEffect(() => {
    if (factUnit <= 0 || specSeq <= 0) return;
    let cancelled = false;
    fetchModels(factUnit, specSeq)
      .then((rows) => {
        if (!cancelled) setModels(rows);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(`기종 조회 실패: ${String(e)}`);
      });
    return () => {
      cancelled = true;
    };
  }, [factUnit, specSeq]);

  // 하위 조건 초기화는 이벤트 핸들러에서 수행 (effect 내 동기 setState 금지)
  const onChangeFactUnit = useCallback((value: number) => {
    setFactUnit(value);
    setSpecs([]);
    setModels([]);
    setSpecSeq(0);
    setModelSeq(0);
  }, []);

  const onChangeSpecSeq = useCallback((value: number) => {
    setSpecSeq(value);
    setModels([]);
    setModelSeq(0);
  }, []);

  // 조회 버튼 — ERP 동일하게 버튼 클릭 시에만 실행 (자동조회 없음)
  const onQuery = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchSummary({
      factUnit,
      specSeq,
      modelSeq,
      serialNo,
      yearMonth: yearMonth.replace("-", ""),
    })
      .then((result) => {
        setData(result);
        setQueried(true);
      })
      .catch((e: unknown) => setError(`조회 실패: ${String(e)}`))
      .finally(() => setLoading(false));
  }, [factUnit, specSeq, modelSeq, serialNo, yearMonth]);

  return (
    <div
      className="flex h-screen flex-col gap-1.5 bg-[#eceef1] p-1.5"
      style={{
        fontFamily:
          "'돋움', Dotum, '굴림', Gulim, 'Malgun Gothic', sans-serif",
      }}
    >
      {/* 상단 타이틀 바 */}
      <div className="flex shrink-0 items-center gap-3 border border-[#b6bcc4] bg-[#2e4a6b] px-3 py-1.5">
        <h1 className="text-[15px] font-bold text-white">
          POP 공정흐름별 공수집계_evdm
        </h1>
        <span className="ml-auto text-[11px] text-[#c8d6e8]">
          {loading ? "조회중…" : "조회 전용"}
        </span>
      </div>

      {/* 툴바 — ERP [🔍 조회] + 뷰 토글/범례 */}
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border border-[#b6bcc4] bg-white px-2 py-1">
        <button
          type="button"
          onClick={onQuery}
          disabled={loading}
          className="flex items-center gap-1 border border-[#8fa3b8] bg-[#f2f6fa] px-3 py-0.5 text-[13px] font-bold text-[#1b2430] hover:bg-[#e2ecf5] disabled:opacity-50"
        >
          <span aria-hidden>🔍</span> 조회
        </button>

        {/* 뷰 모드 세그먼트 */}
        <div className="flex overflow-hidden rounded-sm border border-[#8fa3b8] text-[12px] font-bold">
          <button
            type="button"
            onClick={() => setViewMode("enhanced")}
            className={
              viewMode === "enhanced"
                ? "bg-[#2e4a6b] px-2.5 py-0.5 text-white"
                : "bg-white px-2.5 py-0.5 text-[#4d5d70] hover:bg-[#eef3f9]"
            }
          >
            식별 개선
          </button>
          <button
            type="button"
            onClick={() => setViewMode("erp")}
            className={
              viewMode === "erp"
                ? "bg-[#2e4a6b] px-2.5 py-0.5 text-white"
                : "bg-white px-2.5 py-0.5 text-[#4d5d70] hover:bg-[#eef3f9]"
            }
          >
            ERP 원형
          </button>
        </div>

        {viewMode === "enhanced" ? (
          <>
            {/* 공수 히트 범례 */}
            <div className="flex items-center gap-2 text-[11px] text-[#4d5d70]">
              <span className="font-bold">작업공수</span>
              {HEAT_BUCKETS.map((b) => (
                <span key={b.label} className="flex items-center gap-1">
                  <span
                    aria-hidden
                    className="inline-block h-3 w-3 rounded-[2px] border border-[#b6c2cf]"
                    style={{ backgroundColor: b.bg }}
                  />
                  {b.label}
                </span>
              ))}
            </div>
            <label className="flex items-center gap-1 text-[11.5px] text-[#4d5d70]">
              <input
                type="checkbox"
                checked={showEmpty}
                onChange={(e) => setShowEmpty(e.target.checked)}
              />
              공수 없는 유형 표시
              {groupStats && !showEmpty && groupStats.hidden > 0
                ? ` (${groupStats.hidden}개 숨김)`
                : null}
            </label>
            {groupStats ? (
              <span className="rounded-sm bg-[#eef3f9] px-1.5 py-0.5 text-[11px] font-bold text-[#334155]">
                공수 있는 유형 {groupStats.used}/{groupStats.total}
              </span>
            ) : null}
          </>
        ) : null}

        {error ? (
          <span className="text-[12px] font-bold text-[#c62828]">{error}</span>
        ) : null}
      </div>

      {/* 조회조건 그룹박스 */}
      <section className="shrink-0 border border-[#b6bcc4] bg-white">
        <header className="flex items-center gap-1.5 border-b border-[#d7dbe0] bg-[#fbfcfd] px-2 py-1">
          <span
            aria-hidden
            className="inline-block h-2.5 w-2.5 rounded-full border-[3px] border-[#1e6ad4]"
          />
          <h2 className="text-[13px] font-bold text-[#1b2430]">조회조건</h2>
        </header>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-3 py-2">
          <label className="flex items-center gap-1.5">
            <span className={`${LABEL_CLS} text-[#e8641b]`}>생산사업장</span>
            <select
              value={factUnit}
              onChange={(e) => onChangeFactUnit(Number(e.target.value))}
              className={`${INPUT_CLS} w-[110px]`}
            >
              {factUnits.map((f) => (
                <option key={f.factUnit} value={f.factUnit}>
                  {f.factUnitName}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1.5">
            <span className={LABEL_CLS}>사양구조</span>
            <select
              value={specSeq}
              onChange={(e) => onChangeSpecSeq(Number(e.target.value))}
              className={`${INPUT_CLS} w-[130px]`}
            >
              <option value={0}>전체</option>
              {specs.map((s) => (
                <option key={s.specSeq} value={s.specSeq}>
                  {s.specName}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1.5">
            <span className={LABEL_CLS}>기종</span>
            <select
              value={modelSeq}
              onChange={(e) => setModelSeq(Number(e.target.value))}
              disabled={specSeq <= 0}
              className={`${INPUT_CLS} w-[130px] disabled:bg-[#f3f4f6]`}
              title={specSeq <= 0 ? "사양구조를 먼저 선택하세요 (ERP 코드헬프 동일)" : undefined}
            >
              <option value={0}>전체</option>
              {models.map((m) => (
                <option key={m.modelSeq} value={m.modelSeq}>
                  {m.modelName}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1.5">
            <span className={LABEL_CLS}>호기</span>
            <input
              type="text"
              value={serialNo}
              onChange={(e) => setSerialNo(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onQuery();
              }}
              className={`${INPUT_CLS} w-[100px]`}
            />
          </label>
          <label className="flex items-center gap-1.5">
            <span className={LABEL_CLS}>지정년월</span>
            <input
              type="month"
              value={yearMonth}
              onChange={(e) => setYearMonth(e.target.value)}
              className={`${INPUT_CLS} w-[130px]`}
            />
          </label>
        </div>
      </section>

      {/* 그리드 */}
      <div className="min-h-0 flex-1 border border-[#b6bcc4]">
        {viewMode === "enhanced" ? (
          <EnhancedGrid
            columns={data?.columns ?? []}
            rows={data?.rows ?? []}
            loading={loading}
            queried={queried}
            showEmpty={showEmpty}
          />
        ) : (
          <SummaryGrid
            columns={data?.columns ?? []}
            rows={data?.rows ?? []}
            loading={loading}
            queried={queried}
          />
        )}
      </div>
    </div>
  );
}
