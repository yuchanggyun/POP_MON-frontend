// app/(protected)/pop/in-rate/Client.tsx
// POP 소요자재 입고정보 조회_evdm (PgmSeq 2003805) 웹 재현 — 조회 전용
// 원화면 Lua 규칙 재현: 기종/호기 세로병합, 100% 녹색(#19CB1D), 호기 줄무늬(#DBEEF3)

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

const GREEN = "#19CB1D"; // Lua -15086819
const ZEBRA_BG = "#DBEEF3"; // Lua -2363661
const QTY_DELV = "#1d5fa8"; // 납품량
const QTY_OUT = "#8a5a00"; // 생산불출수량
const FIXED_BG = "#eaf3fb"; // ERP 고정컬럼 톤
const BORDER = "#c3c9d1";

const HEADER_CLS =
  "border border-[#aab4c0] bg-[#dce7f3] px-1 text-center text-[12px] font-bold text-[#1b2430]";
const FILTER_LABEL_CLS = "shrink-0 text-[13px] font-bold text-[#333c48]";
const FILTER_INPUT_CLS =
  "h-[26px] border border-[#9aa3ae] bg-[#eaf3fb] px-1.5 text-[13px] outline-none focus:bg-white";
const BTN_CLS =
  "h-[30px] border border-[#8d949e] bg-gradient-to-b from-white to-[#dfe3e8] px-4 text-[13px] font-bold text-[#1b2430] shadow-sm hover:from-[#f2f6fb] hover:to-[#cfd6de] active:translate-y-px";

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

/** ERP 그리드의 ■ 막대 재현: 10칸 세그먼트 + 백분율 (100% = 녹색) */
function RateCell({ raw, bg }: { raw: string | null; bg: string }) {
  const rate = parseInRate(raw);
  if (!rate) {
    return (
      <td className="border px-1" style={{ borderColor: BORDER, backgroundColor: bg }} />
    );
  }
  const complete = isComplete(rate);
  const fill = complete ? GREEN : "#2f3640";
  return (
    <td
      className="border px-1"
      style={{ borderColor: BORDER, backgroundColor: bg }}
    >
      <div className="flex items-center gap-1.5">
        <div className="flex gap-[1px]">
          {Array.from({ length: 10 }, (_, i) => (
            <span
              key={i}
              className="inline-block h-[11px] w-[7px]"
              style={{
                backgroundColor: i < rate.blocks ? fill : "transparent",
              }}
            />
          ))}
        </div>
        <span
          className="whitespace-nowrap text-[12px]"
          style={complete ? { color: GREEN, fontWeight: 700 } : undefined}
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
  });
  const dataQ = useQuery({
    queryKey: ["popInRate", applied, apiBase],
    queryFn: () => fetchInRate(applied, apiBase),
    refetchOnWindowFocus: false,
    retry: 3,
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

  const onChangeFactUnit = (v: number) => {
    setFactUnit(v);
    setSpecSeq(0);
    setModelSeq(0);
  };
  const onSearch = () => setApplied({ factUnit, specSeq, modelSeq, serialNo });

  return (
    <div className="flex h-screen flex-col bg-[#f4f6f9] p-2">
      {/* 타이틀 + 조회 */}
      <div className="mb-2 flex items-center gap-3">
        <h1 className="text-[15px] font-bold text-[#1b2430]">
          POP 소요자재 입고정보 조회
        </h1>
        <span className="text-[12px] text-[#5b6470]">
          {dataQ.isFetching
            ? "조회중…"
            : dataQ.isError
              ? `오류: ${(dataQ.error as Error).message}`
              : `조회 ${dataQ.data?.total ?? 0}건`}
        </span>
        <span className="text-[12px] text-[#5b6470]">
          {qtyQ.data?.status === "computing"
            ? "· 납품/불출 수량 계산중… (최대 2분)"
            : qtyQ.data?.status === "ready" && qtyQ.data.computedAt
              ? `· 수량 산출 ${new Date(qtyQ.data.computedAt).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}`
              : qtyQ.data?.status === "error"
                ? "· 수량 계산 오류"
                : ""}
        </span>
        {qtyQ.data?.status === "ready" && (
          <button
            type="button"
            className="h-[22px] border border-[#9aa3ae] bg-white px-2 text-[11px] text-[#333c48] hover:bg-[#eef4fa]"
            onClick={() => {
              void fetchInRateQuantities(applied.factUnit, true, apiBase).then(
                () => qtyQ.refetch(),
              );
            }}
          >
            수량갱신
          </button>
        )}
      </div>

      {/* 조회조건 (원화면 GroupBox) */}
      <fieldset className="mb-2 border border-[#aab4c0] bg-white px-3 pb-2 pt-1">
        <legend className="px-1 text-[12px] font-bold text-[#4c5866]">
          조회조건
        </legend>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <label className="flex items-center gap-1.5">
            <span className={`${FILTER_LABEL_CLS} text-[#d2691e]`}>
              생산사업장
            </span>
            <select
              className={`${FILTER_INPUT_CLS} w-[130px]`}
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
              className={`${FILTER_INPUT_CLS} w-[130px]`}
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
              className={`${FILTER_INPUT_CLS} w-[120px]`}
              value={serialNo}
              placeholder="정확 일치"
              onChange={(e) => setSerialNo(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onSearch();
              }}
            />
          </label>
          <button type="button" className={BTN_CLS} onClick={onSearch}>
            조회
          </button>
        </div>
      </fieldset>

      {/* 그리드 */}
      <div className="min-h-0 flex-1 overflow-auto border border-[#aab4c0] bg-white">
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
                className={`${HEADER_CLS} sticky left-0 top-0 z-30 h-[26px]`}
              />
              <th
                rowSpan={2}
                className={`${HEADER_CLS} sticky left-[36px] top-0 z-30`}
              >
                기종
              </th>
              <th
                rowSpan={2}
                className={`${HEADER_CLS} sticky left-[126px] top-0 z-30`}
              >
                호기
              </th>
              {PROC_GROUPS.map((n) => (
                <th
                  key={n}
                  colSpan={3}
                  className={`${HEADER_CLS} sticky top-0 z-20`}
                >
                  공정{n}
                </th>
              ))}
            </tr>
            <tr>
              {PROC_GROUPS.map((n) => (
                <RateHeaderCells key={n} qtyReady={qtyMap.size > 0} />
              ))}
            </tr>
          </thead>
          <tbody>
            {rowViews.map((v, i) => {
              const bg = v.zebra ? ZEBRA_BG : "#ffffff";
              return (
                <tr key={i} style={{ height: 25 }}>
                  <td
                    className="sticky left-0 z-10 border px-1 text-center text-[11px] text-[#5b6470]"
                    style={{ borderColor: BORDER, backgroundColor: "#eef0f3" }}
                  >
                    {i + 1}
                  </td>
                  {v.modelSpan > 0 && (
                    <td
                      rowSpan={v.modelSpan}
                      className="sticky left-[36px] z-10 border px-1 text-center text-[12px] font-bold"
                      style={{ borderColor: BORDER, backgroundColor: FIXED_BG }}
                    >
                      {v.row.modelName}
                    </td>
                  )}
                  {v.serialSpan > 0 && (
                    <td
                      rowSpan={v.serialSpan}
                      className="sticky left-[126px] z-10 border px-1 text-center text-[12px] font-bold"
                      style={{ borderColor: BORDER, backgroundColor: FIXED_BG }}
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
                      <ProcGroupCells key={gi} proc={p} bg={bg} qty={qty} />
                    );
                  })}
                </tr>
              );
            })}
            {!dataQ.isFetching && rowViews.length === 0 && (
              <tr>
                <td
                  colSpan={3 + PROC_GROUPS.length * 3}
                  className="border px-3 py-6 text-center text-[13px] text-[#5b6470]"
                  style={{ borderColor: BORDER }}
                >
                  {dataQ.isError ? "조회 오류 — 재시도해 주세요" : "조회 결과 없음"}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RateHeaderCells({ qtyReady }: { qtyReady: boolean }) {
  return (
    <>
      <th className={`${HEADER_CLS} sticky top-[26px] z-20 h-[26px]`}>
        공정흐름명
      </th>
      <th className={`${HEADER_CLS} sticky top-[26px] z-20`}>
        소요자재 입고완료율
      </th>
      <th
        className={`${HEADER_CLS} sticky top-[26px] z-20`}
        title="납품량 / 입고량 / 생산불출수량 (셀 마우스오버 시 소요량 표시)"
      >
        {qtyReady ? (
          <>
            소요자재{" "}
            <span style={{ color: QTY_DELV }}>납품</span>/입고/
            <span style={{ color: QTY_OUT }}>불출</span>
          </>
        ) : (
          "소요자재 입고수량"
        )}
      </th>
    </>
  );
}

function ProcGroupCells({
  proc,
  bg,
  qty,
}: {
  proc: ProcCellData;
  bg: string;
  qty?: InRateQtyRow;
}) {
  return (
    <>
      <td
        className="border px-1.5 text-[12px]"
        style={{ borderColor: BORDER, backgroundColor: bg }}
      >
        <span className="block truncate" title={proc.name ?? undefined}>
          {proc.name ?? ""}
        </span>
      </td>
      <RateCell raw={proc.rate} bg={bg} />
      <td
        className="border px-1.5 text-right text-[12px] tabular-nums"
        style={{ borderColor: BORDER, backgroundColor: bg }}
      >
        {qty ? (
          <span
            className="whitespace-nowrap"
            title={`납품 ${qty.delvQty} · 입고 ${qty.delvInQty} · 생산불출 ${qty.outQty} · 소요 ${qty.needQty}`}
          >
            <span style={{ color: QTY_DELV }}>{qty.delvQty}</span>
            {" / "}
            {qty.delvInQty}
            {" / "}
            <span style={{ color: QTY_OUT }}>{qty.outQty}</span>
          </span>
        ) : (
          (proc.qty ?? "")
        )}
      </td>
    </>
  );
}
