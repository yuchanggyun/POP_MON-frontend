// app/(protected)/pop/in-rate/delays/Client.tsx
// POP 자재 입고/불출 지연현황 — in-rate 계산(RS2)의 자재단위 지연 리스트 뷰 (조회 전용)
// 지연 = 공정흐름 계획시작일 도래 & (입고<소요 = 미입고 | 입고충족·불출<소요 = 미불출)
// (계획종료+30일 fossil 컷, 백엔드 판정 — 카테고리 4종 회사 룰 2026-07-15:
//  미입고는 발주분만, 발주 전은 구매예정일 경과 시 '미입고 예상'. 조사원장
//  docs/superpowers/specs/2026-07-15-in-rate-delays-logic-review.md)
// 디자인: in-rate "관제실 라이트" 팔레트 계승

"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  delayShortOf,
  isExpectedShortage,
  fetchInRateDelays,
  fetchInRateFilters,
  type InRateDelayRow,
} from "../_lib/api";

const INK = "#16222f";
const LINE = "#d8e0e9";
const ZEBRA_BG = "#f2f7fc";
const NUM_FONT = "Bahnschrift, 'Segoe UI', Pretendard, sans-serif";
const FILTER_LABEL_CLS =
  "shrink-0 text-[11px] font-bold uppercase tracking-[0.08em] text-[#5b6b7c]";
const FILTER_INPUT_CLS =
  "h-[30px] rounded-[3px] border border-[#c3cedb] bg-white px-2 text-[13px] text-[#1c2b3a] outline-none transition-colors focus:border-[#1e5fb4] focus:ring-2 focus:ring-[#1e5fb4]/15";
const HEADER_TH =
  "border border-[#c9d4e0] bg-[#eef3f8] px-2 py-1 text-center text-[11.5px] font-bold text-[#33445a] whitespace-nowrap";
const CELL_TD = "border border-[#e1e8f0] px-2 py-[3px] text-[12.5px]";

/** 경과일 심각도: 7일 미만 주의, 7~21 경고, 21+ 심각 */
function delayTone(days: number): { bg: string; fg: string } {
  if (days >= 21) return { bg: "#fde8e8", fg: "#b42318" };
  if (days >= 7) return { bg: "#fef3e2", fg: "#b54708" };
  return { bg: "#eef4ff", fg: "#1e5fb4" };
}

/**
 * 카테고리 — 회사 룰 4종 (2026-07-15 확정):
 * 미입고는 발주 나간 것만, 발주 전은 구매예정일(=공정시작일−리드타임) 경과 시 '미입고 예상'.
 * (조사원장 docs/superpowers/specs/2026-07-15-in-rate-delays-logic-review.md)
 */
type DelayCategory = "" | "unreceived" | "req_pending" | "po_pending" | "unissued";

const CATEGORY_LABEL: Record<string, string> = {
  unreceived: "미입고",
  req_pending: "예상: 요청 미실시",
  po_pending: "예상: 발주 미실시",
  unissued: "미불출",
};

/** 조치 주체 — 필터 칩 툴팁 */
const CATEGORY_OWNER: Record<string, string> = {
  unreceived: "발주분 미입고 — 구매(납품 독촉)",
  req_pending: "구매예정일 경과·요청 없음 — 설계/자재(즉시 구매요청)",
  po_pending: "구매요청 완료·발주 없음 — 구매(발주 처리)",
  unissued: "입고 완료·불출 안 됨 — 창고/현장",
};

const CATEGORY_TONE: Record<string, { bg: string; fg: string }> = {
  unreceived: { bg: "#fde8e8", fg: "#b42318" },
  req_pending: { bg: "#f3e8fd", fg: "#6b21a8" },
  po_pending: { bg: "#e8f0fd", fg: "#1e40af" },
  unissued: { bg: "#fef3e2", fg: "#b54708" },
};

const fmtYmd = (v: string): string =>
  /^\d{8}$/.test(v) ? `${v.slice(2, 4)}.${v.slice(4, 6)}.${v.slice(6, 8)}` : v;

type SortKey = "delayDays" | "serialNo" | "shortQty";

export default function DelaysClient() {
  const searchParams = useSearchParams();
  const apiBase = searchParams.get("apiBase");

  const [factUnit, setFactUnit] = useState(3);
  const [asOf, setAsOf] = useState(""); // 'YYYY-MM-DD' — 빈값 = 현재
  const [flowFilter, setFlowFilter] = useState("");
  const [category, setCategory] = useState<DelayCategory>("");
  const [keyword, setKeyword] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("delayDays");

  const filtersQ = useQuery({
    queryKey: ["in-rate-filters"],
    queryFn: () => fetchInRateFilters(apiBase),
    staleTime: 10 * 60 * 1000,
  });

  const delaysQ = useQuery({
    queryKey: ["in-rate-delays", factUnit, asOf],
    queryFn: () => fetchInRateDelays(factUnit, false, apiBase, asOf || null),
    refetchInterval: (query) =>
      query.state.data?.status === "computing" ? 10_000 : false,
  });

  const modelNameOf = useMemo(() => {
    const map = new Map<number, string>();
    filtersQ.data?.models.forEach((m) => map.set(m.modelSeq, m.modelName));
    return (seq: number) => map.get(seq) ?? String(seq);
  }, [filtersQ.data]);

  const allRows = useMemo(
    () => delaysQ.data?.rows ?? [],
    [delaysQ.data?.rows],
  );

  const flows = useMemo(
    () => Array.from(new Set(allRows.map((r) => r.procTypeName))).sort(),
    [allRows],
  );

  const rows = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    const filtered = allRows.filter((r) => {
      if (category && r.category !== category) return false;
      if (flowFilter && r.procTypeName !== flowFilter) return false;
      if (kw) {
        const hay =
          `${r.modelName || modelNameOf(r.modelSeq)} ${r.serialNo} ${r.itemNo} ${r.itemName}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
    const cmp: Record<SortKey, (a: InRateDelayRow, b: InRateDelayRow) => number> =
      {
        delayDays: (a, b) => b.delayDays - a.delayDays,
        serialNo: (a, b) => a.serialNo.localeCompare(b.serialNo),
        shortQty: (a, b) => delayShortOf(b) - delayShortOf(a),
      };
    return [...filtered].sort(
      (a, b) => cmp[sortKey](a, b) || a.serialNo.localeCompare(b.serialNo),
    );
  }, [allRows, category, flowFilter, keyword, sortKey, modelNameOf]);

  const stats = useMemo(() => {
    const serials = new Set(rows.map((r) => `${r.modelSeq}|${r.serialNo}`));
    const maxDelay = rows.reduce((m, r) => Math.max(m, r.delayDays), 0);
    const shortSum = rows.reduce((s, r) => s + delayShortOf(r), 0);
    const byCat = (c: string) =>
      rows.reduce((n, r) => n + (r.category === c ? 1 : 0), 0);
    return {
      count: rows.length,
      unreceived: byCat("unreceived"),
      reqPending: byCat("req_pending"),
      poPending: byCat("po_pending"),
      unissued: byCat("unissued"),
      serials: serials.size,
      maxDelay,
      shortSum,
    };
  }, [rows]);

  const status = delaysQ.data?.status;
  const computedAt = delaysQ.data?.computedAt;

  return (
    <div className="min-h-screen bg-[#f6f8fb] text-slate-900">
      {/* 잉크 네이비 밴드 */}
      <div className="px-5 py-3" style={{ background: INK }}>
        <div className="flex items-baseline gap-3">
          <h1 className="text-[19px] font-black tracking-tight text-white">
            자재 입고/불출 지연현황
          </h1>
          <span className="text-[12px] text-slate-300">
            미입고=발주분만(발주&gt;0 &amp; 입고&lt;소요) · 미입고 예상=발주 전 &amp; 구매예정일(공정시작−리드타임) 경과 ·
            미불출=입고충족 &amp; 불출&lt;소요 (계획종료+30일 이내)
          </span>
          <a
            href="/pop/in-rate"
            className="ml-auto text-[12px] text-slate-300 underline-offset-2 hover:text-white hover:underline"
          >
            ← 소요자재 입고정보
          </a>
        </div>
      </div>

      {/* 필터 바 */}
      <div
        className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b bg-white px-5 py-2.5"
        style={{ borderColor: LINE }}
      >
        <label className="flex items-center gap-2">
          <span className={FILTER_LABEL_CLS}>사업장</span>
          <select
            className={FILTER_INPUT_CLS}
            value={factUnit}
            onChange={(e) => setFactUnit(Number(e.target.value))}
          >
            {(filtersQ.data?.factUnits ?? []).map((f) => (
              <option key={f.factUnit} value={f.factUnit}>
                {f.factUnitName}
              </option>
            ))}
            {!filtersQ.data && <option value={3}>특장</option>}
          </select>
        </label>
        <label className="flex items-center gap-2">
          <span className={FILTER_LABEL_CLS}>기준일</span>
          <input
            type="date"
            className={FILTER_INPUT_CLS}
            value={asOf}
            onChange={(e) => setAsOf(e.target.value)}
          />
        </label>
        <label className="flex items-center gap-2">
          <span className={FILTER_LABEL_CLS}>구분</span>
          <select
            className={FILTER_INPUT_CLS}
            value={category}
            onChange={(e) => setCategory(e.target.value as DelayCategory)}
          >
            <option value="">전체</option>
            <option value="unreceived">미입고 (발주분)</option>
            <option value="req_pending">예상: 요청 미실시</option>
            <option value="po_pending">예상: 발주 미실시</option>
            <option value="unissued">미불출</option>
          </select>
        </label>
        <label className="flex items-center gap-2">
          <span className={FILTER_LABEL_CLS}>공정흐름</span>
          <select
            className={FILTER_INPUT_CLS}
            value={flowFilter}
            onChange={(e) => setFlowFilter(e.target.value)}
          >
            <option value="">전체</option>
            {flows.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2">
          <span className={FILTER_LABEL_CLS}>검색</span>
          <input
            className={FILTER_INPUT_CLS}
            placeholder="기종/호기/품번/품명"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
        </label>
        <label className="flex items-center gap-2">
          <span className={FILTER_LABEL_CLS}>정렬</span>
          <select
            className={FILTER_INPUT_CLS}
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
          >
            <option value="delayDays">경과일 ↓</option>
            <option value="shortQty">부족수량 ↓</option>
            <option value="serialNo">호기</option>
          </select>
        </label>
        <button
          type="button"
          className="ml-auto h-[30px] rounded-[3px] border border-[#c3cedb] bg-white px-3 text-[12px] font-bold text-[#33445a] hover:bg-[#eef3f8]"
          onClick={() => delaysQ.refetch()}
        >
          새로고침
        </button>
      </div>

      {/* 요약 스탯 */}
      <div className="flex flex-wrap items-center gap-5 px-5 py-2.5 text-[13px]">
        <span>
          지연 자재{" "}
          <b className="text-[16px]" style={{ fontFamily: NUM_FONT }}>
            {stats.count.toLocaleString()}
          </b>{" "}
          건{" "}
          <span className="text-[11.5px] text-[#5b6b7c]">
            (미입고 {stats.unreceived.toLocaleString()} · 예상{" "}
            {(stats.reqPending + stats.poPending).toLocaleString()}
            <span className="text-[10.5px]">
              [요청 {stats.reqPending.toLocaleString()}·발주{" "}
              {stats.poPending.toLocaleString()}]
            </span>{" "}
            · 미불출 {stats.unissued.toLocaleString()})
          </span>
        </span>
        <span>
          호기{" "}
          <b className="text-[16px]" style={{ fontFamily: NUM_FONT }}>
            {stats.serials}
          </b>{" "}
          대
        </span>
        <span>
          부족수량 합계{" "}
          <b className="text-[16px]" style={{ fontFamily: NUM_FONT }}>
            {stats.shortSum.toLocaleString()}
          </b>
        </span>
        <span>
          최장 경과{" "}
          <b className="text-[16px] text-[#b42318]" style={{ fontFamily: NUM_FONT }}>
            D+{stats.maxDelay}
          </b>
        </span>
        <span className="ml-auto text-[11.5px] text-[#5b6b7c]">
          {status === "computing"
            ? "계산 중… (60~90초, 자동 갱신)"
            : status === "error"
              ? "계산 오류 — 새로고침으로 재시도"
              : computedAt
                ? `산출 ${new Date(computedAt).toLocaleTimeString("ko-KR")}`
                : ""}
        </span>
      </div>

      {/* 본문 */}
      {status === "computing" && rows.length === 0 ? (
        <div className="px-5 py-16 text-center text-[14px] text-[#5b6b7c]">
          자재 추적 계산 중입니다… 완료되면 자동으로 표시됩니다.
        </div>
      ) : rows.length === 0 ? (
        <div className="px-5 py-16 text-center text-[14px] text-[#5b6b7c]">
          조건에 해당하는 지연 자재가 없습니다.
        </div>
      ) : (
        <div className="overflow-x-auto px-5 pb-8">
          <table className="w-full border-collapse bg-white">
            <thead>
              <tr>
                <th className={HEADER_TH}>기종</th>
                <th className={HEADER_TH}>호기</th>
                <th className={HEADER_TH}>공정흐름</th>
                <th className={HEADER_TH}>계획기간</th>
                <th className={HEADER_TH}>경과</th>
                <th className={HEADER_TH}>구분</th>
                <th className={HEADER_TH}>구매예정일</th>
                <th className={HEADER_TH}>품번</th>
                <th className={HEADER_TH}>품명</th>
                <th className={HEADER_TH}>소요</th>
                <th className={HEADER_TH}>납품</th>
                <th className={HEADER_TH}>입고</th>
                <th className={HEADER_TH}>부족</th>
                <th className={HEADER_TH}>불출</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const tone = delayTone(r.delayDays);
                return (
                  <tr
                    key={`${r.modelSeq}|${r.serialNo}|${r.procTypeName}|${r.itemSeq}`}
                    style={{ background: i % 2 === 1 ? ZEBRA_BG : "white" }}
                  >
                    <td className={CELL_TD}>
                      {r.modelName || modelNameOf(r.modelSeq)}
                    </td>
                    <td
                      className={`${CELL_TD} font-bold`}
                      style={{ fontFamily: NUM_FONT }}
                    >
                      {r.serialNo}
                    </td>
                    <td className={CELL_TD}>{r.procTypeName}</td>
                    <td
                      className={`${CELL_TD} whitespace-nowrap text-center`}
                      style={{ fontFamily: NUM_FONT }}
                    >
                      {fmtYmd(r.flowSrt)} ~ {fmtYmd(r.flowEnd)}
                    </td>
                    <td className={`${CELL_TD} text-center`}>
                      <span
                        className="inline-block rounded-full px-2 py-[1px] text-[11.5px] font-black"
                        style={{
                          background: tone.bg,
                          color: tone.fg,
                          fontFamily: NUM_FONT,
                        }}
                      >
                        D+{r.delayDays}
                      </span>
                    </td>
                    <td className={`${CELL_TD} text-center`}>
                      <span
                        className="inline-block rounded px-1.5 py-[1px] text-[11px] font-bold"
                        style={{
                          background: CATEGORY_TONE[r.category].bg,
                          color: CATEGORY_TONE[r.category].fg,
                        }}
                        title={CATEGORY_OWNER[r.category]}
                      >
                        {CATEGORY_LABEL[r.category]}
                      </span>
                    </td>
                    {/* 구매예정일 = 공정시작일 − 리드타임. 미입고 예상은 이 날짜 경과가 판정 근거 */}
                    <td
                      className={`${CELL_TD} whitespace-nowrap text-center`}
                      style={{ fontFamily: NUM_FONT }}
                      title="구매예정일자 = 공정계획시작일 − 리드타임(특장 21일/그외 5일 + 도장조정)"
                    >
                      {r.requestDate ? fmtYmd(r.requestDate) : "–"}
                      {isExpectedShortage(r.category) &&
                        (r.reqOverdueDays ?? 0) > 0 && (
                          <span className="ml-1 rounded-full bg-[#f3e8fd] px-1.5 py-[1px] text-[10.5px] font-black text-[#6b21a8]">
                            +{r.reqOverdueDays}d
                          </span>
                        )}
                    </td>
                    <td className={CELL_TD} style={{ fontFamily: NUM_FONT }}>
                      {r.itemNo}
                    </td>
                    <td className={CELL_TD}>{r.itemName}</td>
                    <td
                      className={`${CELL_TD} text-right`}
                      style={{ fontFamily: NUM_FONT }}
                    >
                      {r.needQty.toLocaleString()}
                    </td>
                    <td
                      className={`${CELL_TD} text-right text-[#1e5fb4]`}
                      style={{ fontFamily: NUM_FONT }}
                    >
                      {r.delvQty.toLocaleString()}
                    </td>
                    <td
                      className={`${CELL_TD} text-right`}
                      style={{ fontFamily: NUM_FONT }}
                    >
                      {r.delvInQty.toLocaleString()}
                    </td>
                    <td
                      className={`${CELL_TD} text-right font-black`}
                      style={{
                        fontFamily: NUM_FONT,
                        color: CATEGORY_TONE[r.category].fg,
                      }}
                    >
                      {delayShortOf(r).toLocaleString()}
                    </td>
                    <td
                      className={`${CELL_TD} text-right text-[#a16207]`}
                      style={{ fontFamily: NUM_FONT }}
                    >
                      {r.outQty.toLocaleString()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
