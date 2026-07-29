"use client";
// app/(protected)/pop/mm-out-req-item-status/Client.tsx
// 자재출고요청품목현황_evdm (PgmSeq 2003412) 웹 재현 — 조회 전용.
// 원화면 조회조건은 4개뿐이다: 요청일 From/To · 작업지시번호 · 생산사업장.
//
// 생산사업장: 원화면은 DefaultValue='CNST_FACTUNIT'로 지정된 채 열리므로 웹도 첫 항목을
// 기본 선택한다. 다만 이 화면은 전체 조회도 3,257행/7.8초로 안전해 '전체'를 남겨둔다
// (2002757은 전체가 24,029행/104초라 필수 강제 — 화면별로 다르며, 실측에 근거한다).
//
// ★ 페이징 (S-10, 2026-07-28 전환)
//   조회 1회 = SP 1회. 받은 스냅샷을 화면 안에서 200행씩 나눠 보여줄 뿐,
//   페이지를 넘길 때 서버에 다시 묻지 않는다.
//   이 화면 SP의 정렬은 `ORDER BY ITEMNO` 단일 비유일키라 동률 구간의 순서가
//   실행마다 달라질 수 있다 → 재조회 방식이면 그 구간에서 중복·누락이 난다(R-06).
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  fetchFactUnits,
  fetchRows,
  type FactUnitRow,
  type RowsSnapshot,
} from "./_lib/api";
import RowsGrid from "./_components/RowsGrid";

const PAGE_SIZE = 200;

function defaultRange(): { from: string; to: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return { from: `${y}-${m}-01`, to: `${y}-${m}-${d}` };
}

function toYmd(v: string): string {
  return v.replaceAll("-", "");
}

export default function MmOutReqItemStatusClient() {
  const init = defaultRange();

  const [factUnits, setFactUnits] = useState<FactUnitRow[]>([]);
  const [factUnit, setFactUnit] = useState<number>(0);
  const [reqDate, setReqDate] = useState<string>(init.from);
  const [reqDateTo, setReqDateTo] = useState<string>(init.to);
  const [workOrderNo, setWorkOrderNo] = useState<string>("");

  const [data, setData] = useState<RowsSnapshot | null>(null);
  /** 표시 페이지 — 서버 페이지가 아니다 */
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchFactUnits()
      .then((r) => {
        if (!cancelled) setFactUnits(r);
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setError(
            `생산사업장 조회 실패: ${e instanceof Error ? e.message : String(e)}`,
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  /** 조회 — **여기서만 서버를 부른다.** 페이지 이동은 이 함수를 부르지 않는다. */
  const runSearch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchRows({
        reqDate: toYmd(reqDate),
        reqDateTo: toYmd(reqDateTo),
        workOrderNo: workOrderNo || undefined,
        factUnit: factUnit || undefined,
      });
      setData(result);
      setPage(1);
    } catch (e) {
      setData(null);
      setError(e instanceof Error ? e.message : "조회 실패");
    } finally {
      setLoading(false);
    }
  }, [reqDate, reqDateTo, workOrderNo, factUnit]);

  const onSearch = useCallback(() => void runSearch(), [runSearch]);

  // ── 표시 분할 — 받은 스냅샷을 자를 뿐, 서버에 다시 묻지 않는다 ──────────
  const totalPages = data ? Math.max(1, Math.ceil(data.rowCount / PAGE_SIZE)) : 1;
  const pageRows = useMemo(
    () => (data ? data.rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE) : []),
    [data, page],
  );

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <header className="flex flex-wrap items-end gap-3">
        <h1 className="text-lg font-bold">자재출고요청품목현황</h1>
        <span className="text-xs font-semibold text-zinc-400">조회 전용</span>
        {data && (
          <span className="text-xs text-zinc-500">
            SP {(data.elapsedMs / 1000).toFixed(1)}초
          </span>
        )}
      </header>

      <section className="flex flex-wrap items-end gap-3 rounded border border-zinc-200 bg-white px-3 py-2.5">
        <label className="text-sm">
          요청일
          <input
            type="date"
            className="ml-1 rounded border px-2 py-1"
            value={reqDate}
            onChange={(e) => setReqDate(e.target.value)}
          />
        </label>
        <label className="text-sm">
          ~
          <input
            type="date"
            className="ml-1 rounded border px-2 py-1"
            value={reqDateTo}
            onChange={(e) => setReqDateTo(e.target.value)}
          />
        </label>
        <label className="text-sm">
          생산사업장
          <select
            className="ml-1 rounded border px-2 py-1"
            value={factUnit}
            onChange={(e) => setFactUnit(Number(e.target.value))}
          >
            <option value={0}>전체</option>
            {factUnits.map((f) => (
              <option key={f.factUnit} value={f.factUnit}>
                {f.factUnitName}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          작업지시번호
          <input
            type="text"
            className="ml-1 w-36 rounded border px-2 py-1"
            value={workOrderNo}
            onChange={(e) => setWorkOrderNo(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onSearch();
            }}
          />
        </label>
        <button
          type="button"
          onClick={onSearch}
          disabled={loading}
          className="rounded bg-zinc-800 px-4 py-1.5 text-sm text-white disabled:opacity-50"
        >
          {loading ? "조회 중..." : "조회"}
        </button>
      </section>

      <p className="text-xs text-zinc-400">
        조회기간은 최대 31일입니다. 조회는 한 번에 전체를 가져와 {PAGE_SIZE}행씩 나눠
        보여줍니다 — 페이지를 넘겨도 다시 조회하지 않습니다.
      </p>

      {error && (
        <div className="flex items-center gap-2 rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">
          <span>{error}</span>
          <button type="button" onClick={onSearch} className="underline">
            재시도
          </button>
        </div>
      )}

      {data && data.rowCount === 0 && !error && (
        <div className="rounded border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-500">
          조회 결과 없음
        </div>
      )}

      {data && data.rowCount > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-4 rounded border border-zinc-200 bg-white px-3 py-2 text-sm">
            {/* ★ 상한 도달 시 총건수를 단정하지 않는다(S-10). 추정치도 만들지 않는다. */}
            {data.total === null ? (
              <span className="font-semibold text-amber-700">
                {data.rowCount.toLocaleString("ko-KR")}건 표시 · 전체 건수는 알 수
                없습니다 — 상한({data.capN?.toLocaleString("ko-KR")}행)에서
                잘렸습니다. 조건을 좁혀 다시 조회하세요.
              </span>
            ) : (
              <span className="font-semibold">
                총 {data.total.toLocaleString("ko-KR")}건
              </span>
            )}
            <span className="text-zinc-500">
              출고요청수량 {data.totals.qty.toLocaleString("ko-KR")}
            </span>
            <span className="text-zinc-500">
              출고수량 {data.totals.progQty.toLocaleString("ko-KR")}
            </span>
            <span className="text-zinc-500">
              미출고수량 {data.totals.leftQty.toLocaleString("ko-KR")}
            </span>
            <span className="text-zinc-500">
              투입 {data.totals.inQty.toLocaleString("ko-KR")} / 미투입{" "}
              {data.totals.notInQty.toLocaleString("ko-KR")}
            </span>
            {data.totalsPartial && (
              <span className="text-amber-700">(합계는 표시분 기준입니다)</span>
            )}
            <span className="ml-auto flex items-center gap-2">
              {/* 페이지 이동은 서버를 부르지 않는다 — 스냅샷 안에서만 움직인다 */}
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded border px-2 py-0.5 disabled:opacity-40"
              >
                이전
              </button>
              <span className="text-zinc-500">
                {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded border px-2 py-0.5 disabled:opacity-40"
              >
                다음
              </button>
            </span>
          </div>
          <RowsGrid rows={pageRows} />
        </>
      )}
    </div>
  );
}
