// app/(protected)/pop/in-rate/Client.tsx
// POP 소요자재 입고정보 조회_evdm (PgmSeq 2003805) 웹 재현 — 조회 전용
// 디자인: "관제실 라이트" — 잉크 네이비 밴드 + 종이빛 서페이스 + 신호그린(#19CB1D, 원화면 Lua 계승)
// 원화면 규칙 유지: 기종/호기 세로병합, 100% 녹색, 호기 줄무늬 토글, 공정 5그룹 피벗

"use client";

import { Fragment, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  fetchInRate,
  fetchInRateFilters,
  fetchInRateQuantities,
  type InRateQtyRow,
  type InRateQuery,
  type InRateRow,
} from "./_lib/api";
import { isComplete, parseInRate } from "./_lib/parse";

/* ── 팔레트 ────────────────────────────────────────────── */
const GREEN = "#19CB1D"; // Lua -15086819 (100% 신호)
const INK = "#16222f";
const LINE = "#d8e0e9";
const ZEBRA_BG = "#dbeaf7"; // 호기 줄무늬 (Lua #DBEEF3 정제)
const FIXED_BG = "#f2f7fc"; // 고정컬럼
const QTY_DELV = "#1e5fb4"; // 납품량
const QTY_OUT = "#a16207"; // 생산불출수량
const BAR_TRACK = "#e3e9f0";
const BAR_PARTIAL = "#3d4c5c";

const NUM_FONT = "Bahnschrift, 'Segoe UI', Pretendard, sans-serif";

const FILTER_LABEL_CLS =
  "shrink-0 text-[11px] font-bold uppercase tracking-[0.08em] text-[#5b6b7c]";
const FILTER_INPUT_CLS =
  "h-[30px] rounded-[3px] border border-[#c3cedb] bg-white px-2 text-[13px] text-[#1c2b3a] outline-none transition-colors focus:border-[#1e5fb4] focus:ring-2 focus:ring-[#1e5fb4]/15";
const HEADER_TH =
  "border border-[#c9d4e0] bg-[#eef3f8] px-1 text-center text-[11.5px] font-bold text-[#33445a]";

const PROC_GROUPS = [1, 2, 3, 4, 5] as const;

type ProcCellData = {
  name: string | null;
  rate: string | null;
  qty: string | null;
};

/** 수량 매칭 키: 기종+호기+공정흐름명 */
function qtyKey(modelSeq: number, serialNo: string, procTypeName: string) {
  return `${modelSeq}|${serialNo.trim()}|${procTypeName.trim()}`;
}

const procAccessors: ((r: InRateRow) => ProcCellData)[] = [
  (r) => ({ name: r.procTypeName1, rate: r.inRate1, qty: r.inQty1 }),
  (r) => ({ name: r.procTypeName2, rate: r.inRate2, qty: r.inQty2 }),
  (r) => ({ name: r.procTypeName3, rate: r.inRate3, qty: r.inQty3 }),
  (r) => ({ name: r.procTypeName4, rate: r.inRate4, qty: r.inQty4 }),
  (r) => ({ name: r.procTypeName5, rate: r.inRate5, qty: r.inQty5 }),
];

type RowView = {
  row: InRateRow;
  /** 병합 선두 행에서만 >0 (rowSpan), 그 외 0 = 셀 생략 */
  modelSpan: number;
  serialSpan: number;
  zebra: boolean;
};

/** 원화면 Lua 와 동일: SerialNo 가 바뀔 때마다 토글 (첫 그룹 = 줄무늬), 연속 동일값 병합 */
function buildRowViews(rows: InRateRow[]): RowView[] {
  const modelSpans = new Map<number, number>();
  const serialSpans = new Map<number, number>();
  for (let i = 0; i < rows.length; ) {
    let j = i;
    while (j < rows.length && rows[j].modelName === rows[i].modelName) j++;
    modelSpans.set(i, j - i);
    i = j;
  }
  for (let i = 0; i < rows.length; ) {
    let j = i;
    while (j < rows.length && rows[j].serialNo === rows[i].serialNo) j++;
    serialSpans.set(i, j - i);
    i = j;
  }

  let zebra = false;
  let prevSerial: string | null = null;
  return rows.map((row, i) => {
    if (prevSerial !== row.serialNo) {
      zebra = !zebra;
      prevSerial = row.serialNo;
    }
    return {
      row,
      modelSpan: modelSpans.get(i) ?? 0,
      serialSpan: serialSpans.get(i) ?? 0,
      zebra,
    };
  });
}

/** KPI 집계 (로드된 조회 결과 기준) */
function buildKpi(rows: InRateRow[]) {
  const serials = new Set<string>();
  let flows = 0;
  let complete = 0;
  let pctSum = 0;
  for (const r of rows) {
    serials.add(`${r.modelSeq}|${r.serialNo}`);
    for (const acc of procAccessors) {
      const p = acc(r);
      if (!p.name) continue;
      const rate = parseInRate(p.rate);
      if (!rate) continue;
      flows += 1;
      pctSum += rate.pct;
      if (rate.pct === 100) complete += 1;
    }
  }
  return {
    serials: serials.size,
    flows,
    complete,
    avgPct: flows > 0 ? pctSum / flows : 0,
  };
}

/** ERP ■막대 재현: 10칸 세그먼트 + 백분율 (100% = 신호그린) */
function RateCell({ raw, bg }: { raw: string | null; bg: string }) {
  const rate = parseInRate(raw);
  if (!rate) {
    return (
      <td className="border px-1.5" style={{ borderColor: LINE, backgroundColor: bg }} />
    );
  }
  const complete = isComplete(rate);
  const fill = complete ? GREEN : BAR_PARTIAL;
  return (
    <td
      className="border px-1.5"
      style={{ borderColor: LINE, backgroundColor: bg }}
    >
      <div className="flex items-center gap-1.5">
        <div className="flex gap-[2px]">
          {Array.from({ length: 10 }, (_, i) => (
            <span
              key={i}
              className="inline-block h-[10px] w-[7px] rounded-[1.5px]"
              style={{
                backgroundColor: i < rate.blocks ? fill : BAR_TRACK,
              }}
            />
          ))}
        </div>
        <span
          className="whitespace-nowrap text-[12px] tabular-nums"
          style={{
            fontFamily: NUM_FONT,
            color: complete ? GREEN : "#26313e",
            fontWeight: complete ? 700 : 500,
          }}
        >
          {rate.pct.toFixed(1)}%
        </span>
      </div>
    </td>
  );
}

export default function PopInRateClient() {
  // ?apiBase= 진단용 오버라이드 (jegwan 관용구)
  const [apiBase] = useState<string | null>(() =>
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("apiBase")
      : null,
  );

  // 조회조건 (원화면: 생산사업장 기본 특장=FactUnit 3)
  const [factUnit, setFactUnit] = useState(3);
  const [specSeq, setSpecSeq] = useState(0);
  const [modelSeq, setModelSeq] = useState(0);
  const [serialNo, setSerialNo] = useState("");
  const [applied, setApplied] = useState<InRateQuery>({
    factUnit: 3,
    specSeq: 0,
    modelSeq: 0,
    serialNo: "",
  });

  const filtersQ = useQuery({
    queryKey: ["popInRateFilters", apiBase],
    queryFn: () => fetchInRateFilters(apiBase),
    refetchOnWindowFocus: false,
    retry: 3,
    // 백엔드 일시 다운 시 재시도 소진 후에도 자동 회복 (콤보 영구 공백 방지)
    refetchInterval: (query) =>
      query.state.status === "error" || !query.state.data ? 15_000 : false,
  });
  const dataQ = useQuery({
    queryKey: ["popInRate", applied, apiBase],
    queryFn: () => fetchInRate(applied, apiBase),
    refetchOnWindowFocus: false,
    retry: 3,
    refetchInterval: (query) =>
      query.state.status === "error" ? 15_000 : false,
  });
  // 납품/입고/불출 수량 — 백엔드 캐시 (60~90초 계산): computing 동안 10초 폴링
  const qtyQ = useQuery({
    queryKey: ["popInRateQty", applied.factUnit, apiBase],
    queryFn: () => fetchInRateQuantities(applied.factUnit, false, apiBase),
    refetchOnWindowFocus: false,
    retry: 3,
    refetchInterval: (query) =>
      query.state.data?.status === "computing" ? 10_000 : false,
  });

  const qtyMap = useMemo(() => {
    const map = new Map<string, InRateQtyRow>();
    for (const r of qtyQ.data?.rows ?? []) {
      map.set(qtyKey(r.modelSeq, r.serialNo, r.procTypeName), r);
    }
    return map;
  }, [qtyQ.data]);

  const bizUnit = useMemo(
    () =>
      filtersQ.data?.factUnits.find((f) => f.factUnit === factUnit)?.bizUnit ??
      null,
    [filtersQ.data, factUnit],
  );
  const specOptions = useMemo(
    () =>
      (filtersQ.data?.specs ?? []).filter(
        (s) => bizUnit === null || s.bizUnit === bizUnit,
      ),
    [filtersQ.data, bizUnit],
  );
  const modelOptions = useMemo(
    () =>
      (filtersQ.data?.models ?? []).filter(
        (m) => bizUnit === null || m.bizUnit === bizUnit,
      ),
    [filtersQ.data, bizUnit],
  );

  const rowViews = useMemo(
    () => buildRowViews(dataQ.data?.rows ?? []),
    [dataQ.data],
  );
  const kpi = useMemo(() => buildKpi(dataQ.data?.rows ?? []), [dataQ.data]);

  const factUnitName =
    filtersQ.data?.factUnits.find((f) => f.factUnit === applied.factUnit)
      ?.factUnitName ?? "";

  const onChangeFactUnit = (v: number) => {
    setFactUnit(v);
    setSpecSeq(0);
    setModelSeq(0);
  };
  const onSearch = () => {
    const next: InRateQuery = { factUnit, specSeq, modelSeq, serialNo };
    const unchanged =
      next.factUnit === applied.factUnit &&
      next.specSeq === applied.specSeq &&
      next.modelSeq === applied.modelSeq &&
      next.serialNo === applied.serialNo;
    setApplied(next);
    // 조건이 같으면 queryKey 불변 → 명시 재조회 (오류 후 재시도 버튼 역할)
    if (unchanged) {
      void dataQ.refetch();
      if (filtersQ.isError || !filtersQ.data) void filtersQ.refetch();
    }
  };

  const qtyStatusChip =
    qtyQ.data?.status === "computing" ? (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#3d5876] bg-[#22374e] px-2.5 py-0.5 text-[11px] text-[#b8cde3]">
        <span className="inline-block h-[6px] w-[6px] animate-pulse rounded-full bg-[#e8b93e]" />
        납품·불출 계산중
      </span>
    ) : qtyQ.data?.status === "ready" && qtyQ.data.computedAt ? (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#3d5876] bg-[#22374e] px-2.5 py-0.5 text-[11px] text-[#b8cde3]">
        <span className="inline-block h-[6px] w-[6px] rounded-full" style={{ backgroundColor: GREEN }} />
        수량 산출{" "}
        {new Date(qtyQ.data.computedAt).toLocaleTimeString("ko-KR", {
          hour: "2-digit",
          minute: "2-digit",
        })}
      </span>
    ) : qtyQ.data?.status === "error" ? (
      <span className="rounded-full border border-[#7a4646] bg-[#4a2626] px-2.5 py-0.5 text-[11px] text-[#e8b9b9]">
        수량 계산 오류
      </span>
    ) : null;

  return (
    <div
      className="flex h-screen flex-col"
      style={{ backgroundColor: "#eef1f5", color: INK }}
    >
      <style>{`
        @keyframes irFadeDown { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }
        @keyframes irFadeUp { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
        .ir-anim-1 { animation: irFadeDown .35s ease-out both; }
        .ir-anim-2 { animation: irFadeUp .35s .08s ease-out both; }
        .ir-anim-3 { animation: irFadeUp .35s .16s ease-out both; }
        .ir-grid tbody tr:hover td { box-shadow: inset 0 0 0 999px rgba(30,95,180,.045); }
      `}</style>

      {/* ── 타이틀 밴드 ── */}
      <div
        className="ir-anim-1 flex items-center gap-4 px-4 py-2.5"
        style={{
          background: "linear-gradient(180deg, #1d2f44 0%, #15222f 100%)",
          borderBottom: "1px solid #0d1620",
        }}
      >
        <div className="min-w-0">
          <div
            className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[#7f97b0]"
            style={{ fontFamily: NUM_FONT }}
          >
            POP · Material Receipt Monitor
          </div>
          <h1 className="truncate text-[17px] font-bold leading-tight text-[#f2f6fa]">
            소요자재 입고정보 조회
            {factUnitName && (
              <span className="ml-2 text-[13px] font-medium text-[#8fa9c4]">
                {factUnitName}
              </span>
            )}
          </h1>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#3d5876] bg-[#22374e] px-2.5 py-0.5 text-[11px] text-[#b8cde3]">
            {dataQ.isFetching
              ? "조회중…"
              : dataQ.isError
                ? "조회 오류"
                : `${dataQ.data?.total ?? 0} 행`}
          </span>
          {qtyStatusChip}
          {qtyQ.data?.status === "ready" && (
            <button
              type="button"
              className="h-[24px] rounded-[3px] border border-[#4a637f] px-2.5 text-[11px] text-[#c9d9ea] transition-colors hover:bg-[#2a4059]"
              onClick={() => {
                void fetchInRateQuantities(
                  applied.factUnit,
                  true,
                  apiBase,
                ).then(() => qtyQ.refetch());
              }}
            >
              수량갱신
            </button>
          )}
        </div>
      </div>

      {/* ── 조회조건 + KPI ── */}
      <div className="ir-anim-2 flex flex-wrap items-stretch gap-2 px-3 pt-2">
        <div
          className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[4px] border bg-white px-3 py-2"
          style={{ borderColor: LINE }}
        >
          <label className="flex items-center gap-1.5">
            <span className={FILTER_LABEL_CLS} style={{ color: "#b4540a" }}>
              생산사업장
            </span>
            <select
              className={`${FILTER_INPUT_CLS} w-[120px]`}
              value={factUnit}
              onChange={(e) => onChangeFactUnit(Number(e.target.value))}
            >
              {(filtersQ.data?.factUnits ?? []).map((f) => (
                <option key={f.factUnit} value={f.factUnit}>
                  {f.factUnitName}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1.5">
            <span className={FILTER_LABEL_CLS}>사양구조</span>
            <select
              className={`${FILTER_INPUT_CLS} w-[150px]`}
              value={specSeq}
              onChange={(e) => setSpecSeq(Number(e.target.value))}
            >
              <option value={0}>전체</option>
              {specOptions.map((s) => (
                <option key={s.specSeq} value={s.specSeq}>
                  {s.specName || `(${s.specSeq})`}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1.5">
            <span className={FILTER_LABEL_CLS}>기종</span>
            <select
              className={`${FILTER_INPUT_CLS} w-[120px]`}
              value={modelSeq}
              onChange={(e) => setModelSeq(Number(e.target.value))}
            >
              <option value={0}>전체</option>
              {modelOptions.map((m) => (
                <option key={m.modelSeq} value={m.modelSeq}>
                  {m.modelName || `(${m.modelSeq})`}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1.5">
            <span className={FILTER_LABEL_CLS}>호기</span>
            <input
              className={`${FILTER_INPUT_CLS} w-[110px]`}
              value={serialNo}
              placeholder="정확 일치"
              onChange={(e) => setSerialNo(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onSearch();
              }}
            />
          </label>
          <button
            type="button"
            className="h-[30px] rounded-[3px] px-5 text-[13px] font-bold text-white shadow-sm transition-colors"
            style={{ backgroundColor: "#1d2f44" }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#2a4361")}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "#1d2f44")}
            onClick={onSearch}
          >
            조회
          </button>
        </div>

        {/* KPI 타일 */}
        <div className="flex gap-2">
          <KpiTile label="호기" value={String(kpi.serials)} />
          <KpiTile
            label="완료 공정흐름"
            value={`${kpi.complete}`}
            sub={`/ ${kpi.flows}`}
            accent={GREEN}
          />
          <KpiTile
            label="평균 입고율"
            value={`${kpi.avgPct.toFixed(1)}%`}
            accent={kpi.avgPct >= 99.95 ? GREEN : "#e8b93e"}
          />
        </div>
      </div>

      {/* ── 그리드 ── */}
      <div className="ir-anim-3 min-h-0 flex-1 px-3 pb-3 pt-2">
        <div
          className="ir-grid h-full overflow-auto rounded-[4px] border bg-white shadow-[0_1px_3px_rgba(22,34,47,.08)]"
          style={{ borderColor: "#c2cdd9" }}
        >
          <table
            className="table-fixed border-collapse"
            style={{ width: 36 + 90 + 100 + 5 * (230 + 190 + 150) }}
          >
            <colgroup>
              <col style={{ width: 36 }} />
              <col style={{ width: 90 }} />
              <col style={{ width: 100 }} />
              {PROC_GROUPS.map((n) => (
                <Fragment key={n}>
                  <col style={{ width: 230 }} />
                  <col style={{ width: 190 }} />
                  <col style={{ width: 150 }} />
                </Fragment>
              ))}
            </colgroup>
            <thead>
              <tr>
                <th
                  rowSpan={2}
                  className={`${HEADER_TH} sticky left-0 top-0 z-30 h-[26px]`}
                />
                <th
                  rowSpan={2}
                  className={`${HEADER_TH} sticky left-[36px] top-0 z-30`}
                >
                  기종
                </th>
                <th
                  rowSpan={2}
                  className={`${HEADER_TH} sticky left-[126px] top-0 z-30`}
                >
                  호기
                </th>
                {PROC_GROUPS.map((n) => (
                  <th
                    key={n}
                    colSpan={3}
                    className="sticky top-0 z-20 border border-[#c9d4e0] px-1 text-center text-[12px] font-bold"
                    style={{
                      background: n % 2 === 1 ? "#dfe9f3" : "#e8eff7",
                      color: "#243a52",
                      borderLeftWidth: n > 1 ? 2 : 1,
                      borderLeftColor: n > 1 ? "#9fb2c6" : "#c9d4e0",
                      fontFamily: NUM_FONT,
                      letterSpacing: "0.04em",
                    }}
                  >
                    공정 {n}
                  </th>
                ))}
              </tr>
              <tr>
                {PROC_GROUPS.map((n) => (
                  <RateHeaderCells
                    key={n}
                    qtyReady={qtyMap.size > 0}
                    groupBoundary={n > 1}
                  />
                ))}
              </tr>
            </thead>
            <tbody>
              {rowViews.map((v, i) => {
                const bg = v.zebra ? ZEBRA_BG : "#ffffff";
                return (
                  <tr key={i} style={{ height: 26 }}>
                    <td
                      className="sticky left-0 z-10 border px-1 text-center text-[11px] tabular-nums text-[#7c8b9c]"
                      style={{
                        borderColor: LINE,
                        backgroundColor: "#f0f3f7",
                        fontFamily: NUM_FONT,
                      }}
                    >
                      {i + 1}
                    </td>
                    {v.modelSpan > 0 && (
                      <td
                        rowSpan={v.modelSpan}
                        className="sticky left-[36px] z-10 border px-1 text-center text-[12.5px] font-bold"
                        style={{
                          borderColor: LINE,
                          backgroundColor: FIXED_BG,
                          fontFamily: NUM_FONT,
                          letterSpacing: "0.03em",
                        }}
                      >
                        {v.row.modelName}
                      </td>
                    )}
                    {v.serialSpan > 0 && (
                      <td
                        rowSpan={v.serialSpan}
                        className="sticky left-[126px] z-10 border px-1 text-center text-[12.5px] font-bold"
                        style={{
                          borderColor: LINE,
                          backgroundColor: FIXED_BG,
                          fontFamily: NUM_FONT,
                          letterSpacing: "0.03em",
                        }}
                      >
                        {v.row.serialNo}
                      </td>
                    )}
                    {procAccessors.map((acc, gi) => {
                      const p = acc(v.row);
                      const qty = p.name
                        ? qtyMap.get(
                            qtyKey(v.row.modelSeq, v.row.serialNo, p.name),
                          )
                        : undefined;
                      return (
                        <ProcGroupCells
                          key={gi}
                          proc={p}
                          bg={bg}
                          qty={qty}
                          groupBoundary={gi > 0}
                        />
                      );
                    })}
                  </tr>
                );
              })}
              {!dataQ.isFetching && rowViews.length === 0 && (
                <tr>
                  <td
                    colSpan={3 + PROC_GROUPS.length * 3}
                    className="border px-3 py-8 text-center text-[13px] text-[#7c8b9c]"
                    style={{ borderColor: LINE }}
                  >
                    {dataQ.isError
                      ? "조회 오류 — 재시도해 주세요"
                      : "조회 결과 없음"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function KpiTile({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: string;
  sub?: string;
  accent?: string;
}) {
  return (
    <div
      className="flex min-w-[104px] flex-col justify-center rounded-[4px] border bg-white px-3 py-1"
      style={{ borderColor: LINE }}
    >
      <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#7c8b9c]">
        {label}
      </span>
      <span className="leading-tight">
        <span
          className="text-[19px] font-bold tabular-nums"
          style={{ fontFamily: NUM_FONT, color: accent ?? INK }}
        >
          {value}
        </span>
        {sub && (
          <span className="ml-1 text-[12px] tabular-nums text-[#7c8b9c]">
            {sub}
          </span>
        )}
      </span>
    </div>
  );
}

function RateHeaderCells({
  qtyReady,
  groupBoundary,
}: {
  qtyReady: boolean;
  groupBoundary: boolean;
}) {
  const boundary = groupBoundary
    ? { borderLeftWidth: 2, borderLeftColor: "#9fb2c6" }
    : {};
  return (
    <>
      <th
        className={`${HEADER_TH} sticky top-[26px] z-20 h-[24px]`}
        style={boundary}
      >
        공정흐름명
      </th>
      <th className={`${HEADER_TH} sticky top-[26px] z-20`}>입고완료율</th>
      <th
        className={`${HEADER_TH} sticky top-[26px] z-20`}
        title="납품량 / 입고량 / 생산불출수량 (셀 마우스오버 시 소요량 표시)"
      >
        {qtyReady ? (
          <>
            <span style={{ color: QTY_DELV }}>납품</span>
            <span className="text-[#94a3b5]">/</span>입고
            <span className="text-[#94a3b5]">/</span>
            <span style={{ color: QTY_OUT }}>불출</span>
          </>
        ) : (
          "입고수량"
        )}
      </th>
    </>
  );
}

function ProcGroupCells({
  proc,
  bg,
  qty,
  groupBoundary,
}: {
  proc: ProcCellData;
  bg: string;
  qty?: InRateQtyRow;
  groupBoundary: boolean;
}) {
  const boundary = groupBoundary
    ? { borderLeftWidth: 2, borderLeftColor: "#b7c5d4" }
    : {};
  return (
    <>
      <td
        className="border px-1.5 text-[12px]"
        style={{ borderColor: LINE, backgroundColor: bg, ...boundary }}
      >
        <span className="block truncate" title={proc.name ?? undefined}>
          {proc.name ?? ""}
        </span>
      </td>
      <RateCell raw={proc.rate} bg={bg} />
      <td
        className="border px-1.5 text-right text-[12px] tabular-nums"
        style={{ borderColor: LINE, backgroundColor: bg, fontFamily: NUM_FONT }}
      >
        {qty ? (
          <span
            className="whitespace-nowrap"
            title={`납품 ${qty.delvQty} · 입고 ${qty.delvInQty} · 생산불출 ${qty.outQty} · 소요 ${qty.needQty}`}
          >
            <span style={{ color: QTY_DELV }}>{qty.delvQty}</span>
            <span className="text-[#a6b3c2]"> / </span>
            {qty.delvInQty}
            <span className="text-[#a6b3c2]"> / </span>
            <span style={{ color: QTY_OUT }}>{qty.outQty}</span>
          </span>
        ) : (
          (proc.qty ?? "")
        )}
      </td>
    </>
  );
}
