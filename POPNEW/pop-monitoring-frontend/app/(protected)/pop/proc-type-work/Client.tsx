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
import {
  formatMinHMM,
  formatMinKorean,
  parseHoursToMin,
  parseKoreanHoursToMin,
} from "./_lib/format";
import { SummaryGrid } from "./_components/SummaryGrid";
import { EnhancedGrid, buildGroups } from "./_components/EnhancedGrid";
import {
  BTN_PRI,
  CARD_CLS,
  FLD_LABEL_CLS,
  SEG_WRAP_CLS,
  SEL_CLS,
  segCls,
} from "./_lib/ui";

type ViewMode = "enhanced" | "erp";

/** 원화면 기본 선택: 특장(3) — SP 개발자 테스트 exec 실측 */
const DEFAULT_FACT_UNIT = 3;

const TILE_CLS = `${CARD_CLS} min-w-[150px] flex-1 px-3.5 py-2.5`;
const TILE_LABEL_CLS = "text-[10.5px] font-bold text-[#8a93a3]";
const TILE_VALUE_CLS = "mt-1 text-[15px] font-extrabold text-[#26324a]";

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

  // 식별 개선 뷰(기본) / ERP 원형 뷰 토글 + 공수 없는 유형 표시 + 정렬(ERP 순서/공수순)
  const [viewMode, setViewMode] = useState<ViewMode>("enhanced");
  const [showEmpty, setShowEmpty] = useState(false);
  const [sortByHours, setSortByHours] = useState(false);

  const groupStats = useMemo(() => {
    if (!data) return null;
    const groups = buildGroups(data.columns, data.rows);
    const used = groups.filter((g) => g.hasHours).length;
    return { total: groups.length, used, hidden: groups.length - used };
  }, [data]);

  // KPI 스트립(표 읽기 전 결론): 대상 호기·월 총공수·발생 유형·단일 최대·최대 투입 유형
  const kpi = useMemo(() => {
    if (!data || data.rows.length === 0 || !groupStats) return null;
    const groups = buildGroups(data.columns, data.rows);
    const grandMin = data.rows.reduce(
      (acc, r) => acc + (parseKoreanHoursToMin(r.totWorkTime) ?? 0),
      0,
    );
    let maxCell: {
      min: number;
      model: string;
      serial: string;
      typeName: string;
    } | null = null;
    let maxGroup: { titleSeq: number; sumMin: number } | null = null;
    for (const g of groups) {
      if (g.hoursColIdx == null) continue;
      let sum = 0;
      for (const r of data.rows) {
        const v = r.cells[String(g.hoursColIdx)] ?? "";
        const min = v ? parseHoursToMin(v) : null;
        if (min == null) continue;
        sum += min;
        if (!maxCell || min > maxCell.min) {
          maxCell = {
            min,
            model: r.modelName,
            serial: r.serialNo,
            typeName:
              g.typeColIdx != null ? (r.cells[String(g.typeColIdx)] ?? "") : "",
          };
        }
      }
      if (sum > 0 && (!maxGroup || sum > maxGroup.sumMin)) {
        maxGroup = { titleSeq: g.titleSeq, sumMin: sum };
      }
    }
    return { rowCount: data.rows.length, grandMin, maxCell, maxGroup };
  }, [data, groupStats]);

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
    <div className="flex h-screen flex-col bg-[#f4f6fa] p-4">
      <div className="mx-auto flex h-full w-full max-w-[1600px] min-w-0 flex-col gap-3">
        {/* 상단 타이틀 */}
        <div className="flex shrink-0 items-center gap-3">
          <h1 className="text-[17px] font-extrabold text-[#26324a]">
            POP 공정흐름별 공수집계
          </h1>
          <span className="text-[11.5px] font-bold text-[#98a3b3]">
            {loading ? "조회중…" : "조회 전용"}
          </span>
        </div>

        {/* 조회조건 카드 */}
        <section
          className={`${CARD_CLS} flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-2.5`}
        >
          <label className={FLD_LABEL_CLS}>생산사업장</label>
          <select
            value={factUnit}
            onChange={(e) => onChangeFactUnit(Number(e.target.value))}
            className={SEL_CLS}
          >
            {factUnits.map((f) => (
              <option key={f.factUnit} value={f.factUnit}>
                {f.factUnitName}
              </option>
            ))}
          </select>
          <label className={FLD_LABEL_CLS}>사양구조</label>
          <select
            value={specSeq}
            onChange={(e) => onChangeSpecSeq(Number(e.target.value))}
            className={SEL_CLS}
          >
            <option value={0}>전체</option>
            {specs.map((s) => (
              <option key={s.specSeq} value={s.specSeq}>
                {s.specName}
              </option>
            ))}
          </select>
          <label className={FLD_LABEL_CLS}>기종</label>
          <select
            value={modelSeq}
            onChange={(e) => setModelSeq(Number(e.target.value))}
            disabled={specSeq <= 0}
            className={SEL_CLS}
            title={specSeq <= 0 ? "사양구조를 먼저 선택하세요 (ERP 코드헬프 동일)" : undefined}
          >
            <option value={0}>전체</option>
            {models.map((m) => (
              <option key={m.modelSeq} value={m.modelSeq}>
                {m.modelName}
              </option>
            ))}
          </select>
          <label className={FLD_LABEL_CLS}>호기</label>
          <input
            type="text"
            value={serialNo}
            placeholder="호기번호"
            onChange={(e) => setSerialNo(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onQuery();
            }}
            className={`${SEL_CLS} w-24`}
          />
          <label className={FLD_LABEL_CLS}>지정년월</label>
          <input
            type="month"
            value={yearMonth}
            onChange={(e) => setYearMonth(e.target.value)}
            className={SEL_CLS}
          />
          <button
            type="button"
            onClick={onQuery}
            disabled={loading}
            className={`${BTN_PRI} ml-auto`}
          >
            {loading ? "조회 중…" : "조회"}
          </button>
        </section>

        {/* 툴바 카드 — 뷰 토글 / 정렬 / 범례 */}
        <div
          className={`${CARD_CLS} flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-2`}
        >
          {/* 뷰 모드 세그먼트 */}
          <div className={SEG_WRAP_CLS}>
            <button
              type="button"
              onClick={() => setViewMode("enhanced")}
              className={segCls(viewMode === "enhanced")}
            >
              식별 개선
            </button>
            <button
              type="button"
              onClick={() => setViewMode("erp")}
              className={segCls(viewMode === "erp")}
            >
              ERP 원형
            </button>
          </div>

          {viewMode === "enhanced" ? (
            <>
              {/* 정렬 세그먼트: ERP 순서 ↔ 공수순 (수용성 보존 — 기본 ERP 순서) */}
              <div className={SEG_WRAP_CLS}>
                <button
                  type="button"
                  onClick={() => setSortByHours(false)}
                  className={segCls(!sortByHours)}
                >
                  ERP 순서
                </button>
                <button
                  type="button"
                  onClick={() => setSortByHours(true)}
                  className={segCls(sortByHours)}
                >
                  공수순
                </button>
              </div>

              {/* 범례: 바 스케일 / 빈 셀 / 상위 3 글리프 */}
              <div className="flex items-center gap-2.5 text-[11px] font-bold text-[#8a93a3]">
                <span className="flex items-center gap-1">
                  <span
                    aria-hidden
                    className="inline-block h-[3px] w-6 rounded-full bg-[#3b82f6]"
                  />
                  바 = 단일 최대 대비
                </span>
                <span>– 실적 없음</span>
                <span className="text-[#e0592e]">①②③ 월 상위 3</span>
              </div>
              <label className="flex items-center gap-1.5 text-[11.5px] font-bold text-[#8a93a3]">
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
                <span className="rounded-full bg-[#eef1f5] px-2.5 py-1 text-[11px] font-extrabold text-[#44546b]">
                  공수 있는 유형 {groupStats.used}/{groupStats.total}
                </span>
              ) : null}
            </>
          ) : null}
        </div>

        {error ? (
          <div className="shrink-0 rounded-lg border border-[#f3c1c1] bg-[#fdeaea] px-3 py-2 text-[12px] font-bold text-[#c22525]">
            {error}
          </div>
        ) : null}

        {/* KPI 타일 — 표 읽기 전 결론 (시안 심사 3렌즈 공통 이식 요소) */}
        {viewMode === "enhanced" && kpi ? (
          <div className="flex shrink-0 flex-wrap gap-3">
            <div className={TILE_CLS}>
              <div className={TILE_LABEL_CLS}>대상 호기</div>
              <div className={TILE_VALUE_CLS}>{kpi.rowCount}대</div>
            </div>
            <div className={TILE_CLS}>
              <div className={TILE_LABEL_CLS}>월 총공수</div>
              <div className={TILE_VALUE_CLS}>{formatMinKorean(kpi.grandMin)}</div>
            </div>
            {groupStats ? (
              <div className={TILE_CLS}>
                <div className={TILE_LABEL_CLS}>공수 발생 유형</div>
                <div className={TILE_VALUE_CLS}>
                  {groupStats.used}
                  <span className="text-[12.5px] font-bold text-[#98a3b3]">
                    /{groupStats.total}
                  </span>
                </div>
              </div>
            ) : null}
            {kpi.maxCell ? (
              <div className={TILE_CLS}>
                <div className={TILE_LABEL_CLS}>단일 최대</div>
                <div className="mt-1 text-[15px] font-extrabold text-[#e0592e]">
                  {formatMinHMM(kpi.maxCell.min)}
                </div>
                <div className="mt-0.5 truncate text-[10.5px] text-[#98a3b3]">
                  {kpi.maxCell.model} #{kpi.maxCell.serial}
                  {kpi.maxCell.typeName ? ` · ${kpi.maxCell.typeName}` : ""}
                </div>
              </div>
            ) : null}
            {kpi.maxGroup ? (
              <div className={TILE_CLS}>
                <div className={TILE_LABEL_CLS}>최대 투입 유형</div>
                <div className={TILE_VALUE_CLS}>제{kpi.maxGroup.titleSeq}</div>
                <div className="mt-0.5 text-[10.5px] text-[#98a3b3]">
                  {formatMinHMM(kpi.maxGroup.sumMin)}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* 그리드 */}
        <div className={`${CARD_CLS} min-h-0 flex-1 overflow-hidden`}>
          {viewMode === "enhanced" ? (
            <EnhancedGrid
              columns={data?.columns ?? []}
              rows={data?.rows ?? []}
              loading={loading}
              queried={queried}
              showEmpty={showEmpty}
              sortByHours={sortByHours}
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

        {/* 각주 (개선 뷰) */}
        {viewMode === "enhanced" && data && data.rows.length > 0 ? (
          <div className="shrink-0 px-1 text-[11px] text-[#98a3b3]">
            제N 순번은 ERP 원형(제1~제{groupStats?.total ?? 35})과 동일 · 셀 유형명은
            헤더 대표 유형과 다른 경우에만 표기 · 소계/합계는 표시 중인 유형 열의 합
          </div>
        ) : null}
      </div>
    </div>
  );
}
