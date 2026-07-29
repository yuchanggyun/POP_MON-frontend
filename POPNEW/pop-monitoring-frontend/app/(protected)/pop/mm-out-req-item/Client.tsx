"use client";
// app/(protected)/pop/mm-out-req-item/Client.tsx
// 자재출고요청품목조회_evdm (PgmSeq 2002757) 웹 재현 — 조회 전용.
//
// 조회조건: 원화면 컨트롤 26개 중 **SP가 실제 적용하는 조건**을 재현한다.
//   - 제공 19개 (요청일F/T·생산사업장·요청번호·진행상태·출고유형·작업지시번호·작업일F/T·
//     공정·워크센터·생산계획번호·자재명·자재번호·호기F/T·프로젝트/번호·생산일자F/T·NULL체크)
//   - 미제공: 기종·납품거래처(SP가 무시) / 부서·사원·입출고창고·출고구분(코드헬프 Seq 미확정)
//     → 근거는 `_lib/constants.ts` OMITTED_CONDITIONS
//
// 원화면과의 의도적 차이 (설계 스펙 §9 A4 승인):
//   - 조회기간 최대 31일  - 생산사업장 필수
//     (전체 조회 = 24,029행/104.4초 → 풀 타임아웃 30초 초과. 원화면도 DefaultValue로 사업장 지정 상태)
//
// ★ 페이징 (S-10, 2026-07-28 전환)
//   조회 1회 = SP 1회다. 받은 스냅샷을 **화면 안에서** 200행씩 나눠 보여줄 뿐,
//   페이지를 넘길 때 서버에 다시 묻지 않는다.
//   이전에는 페이지마다 재조회했고, 그 SP에는 `ORDER BY`가 없어 실행마다 순서가 달라져
//   중복·누락이 생겼다(R-06). 한 번 받은 배열을 나누면 그 결함이 원리적으로 사라진다.
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  fetchDepts,
  fetchFactUnits,
  fetchRows,
  fetchWarehouses,
  type DeptRow,
  type FactUnitRow,
  type RowsSnapshot,
  type WarehouseRow,
} from "./_lib/api";
import { maxRangeDaysFor } from "./_lib/constants";
import RowsGrid from "./_components/RowsGrid";
import SearchForm, {
  INITIAL_FORM,
  toQuery,
  type FormState,
} from "./_components/SearchForm";

const PAGE_SIZE = 200;

/** 원화면 DefaultValue 재현: 요청일 = YMFD(당월 1일) ~ YMD(오늘) */
function defaultRange(): { from: string; to: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return { from: `${y}-${m}-01`, to: `${y}-${m}-${d}` };
}

export default function MmOutReqItemClient() {
  const init = defaultRange();

  const [factUnits, setFactUnits] = useState<FactUnitRow[]>([]);
  const [depts, setDepts] = useState<DeptRow[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseRow[]>([]);
  const [form, setFormState] = useState<FormState>({
    ...INITIAL_FORM,
    reqDate: init.from,
    reqDateTo: init.to,
  });
  const setForm = useCallback(
    (patch: Partial<FormState>) => setFormState((p) => ({ ...p, ...patch })),
    [],
  );

  const [showInternal, setShowInternal] = useState(false);
  const [data, setData] = useState<RowsSnapshot | null>(null);
  /** 표시 페이지 — 서버 페이지가 아니다. 스냅샷 안에서만 움직인다. */
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 생산사업장은 필수다. 원화면이 사업장 지정 상태(DefaultValue='CNST_FACTUNIT')로 열리는 것과
  // 맞추기 위해 콤보 로드 후 첫 항목을 자동 선택한다.
  useEffect(() => {
    let cancelled = false;
    fetchFactUnits()
      .then((r) => {
        if (cancelled) return;
        setFactUnits(r);
        // ★ N1① 무선택 강제 (설계자1 R02) — 첫 항목 자동선택을 **하지 않는다**.
        //   코드헬프 반환 첫 항목은 FactUnit 2(CPT)인데 실사용 1위는 4(ATT)이고,
        //   하필 CPT는 가장 느린 사업장(31일 52초)이다. 자동선택하면 화면을 여는 것만으로
        //   타임아웃 조회에 진입한다. 사용자가 고르기 전에는 SP를 아예 돌리지 않는다.
        //   (P1 성능 + N1 기본값 결함이 이 한 조치로 동시 해소된다)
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

  // 요청부서(343건)·창고(396건)는 전량 로드해도 가볍다(4ms·16ms).
  // 실패해도 조회 자체는 가능하므로 에러 배너를 띄우지 않고 콘솔 경고만 남긴다.
  useEffect(() => {
    let cancelled = false;
    void Promise.allSettled([fetchDepts(), fetchWarehouses()]).then(
      ([d, w]) => {
        if (cancelled) return;
        if (d.status === "fulfilled") setDepts(d.value);
        else console.warn("요청부서 코드헬프 로드 실패", d.reason);
        if (w.status === "fulfilled") setWarehouses(w.value);
        else console.warn("창고 코드헬프 로드 실패", w.reason);
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * 조회 — **여기서만 서버를 부른다.** 페이지 이동은 이 함수를 부르지 않는다.
   * (부르게 되는 순간 S-10 이전 방식으로 되돌아간다)
   */
  const runSearch = useCallback(async (snapshot: FormState) => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchRows(toQuery(snapshot));
      setData(result);
      setPage(1);
    } catch (e) {
      setData(null);
      setError(e instanceof Error ? e.message : "조회 실패");
    } finally {
      setLoading(false);
    }
  }, []);

  const onSearch = useCallback(() => void runSearch(form), [runSearch, form]);
  const onReset = useCallback(() => {
    const r = defaultRange();
    setFormState((p) => ({
      ...INITIAL_FORM,
      reqDate: r.from,
      reqDateTo: r.to,
      factUnit: p.factUnit, // 사업장은 필수라 유지
    }));
    setData(null);
    setError(null);
  }, []);

  // ── 표시 분할 — 받은 스냅샷을 자를 뿐, 서버에 다시 묻지 않는다 ──────────
  const totalPages = data ? Math.max(1, Math.ceil(data.rowCount / PAGE_SIZE)) : 1;
  const pageRows = useMemo(
    () => (data ? data.rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE) : []),
    [data, page],
  );

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <header className="flex flex-wrap items-end gap-3">
        <h1 className="text-lg font-bold">자재출고요청품목조회</h1>
        <span className="text-xs font-semibold text-zinc-400">조회 전용</span>
        {data && (
          <span className="text-xs text-zinc-500">
            SP {(data.elapsedMs / 1000).toFixed(1)}초
          </span>
        )}
        <label className="ml-auto flex items-center gap-1 text-xs text-zinc-500">
          <input
            type="checkbox"
            checked={showInternal}
            onChange={(e) => setShowInternal(e.target.checked)}
          />
          내부코드 표시
        </label>
      </header>

      <SearchForm
        form={form}
        setForm={setForm}
        factUnits={factUnits}
        depts={depts}
        warehouses={warehouses}
        loading={loading}
        onSearch={onSearch}
        onReset={onReset}
      />

      <p className="text-xs text-zinc-400">
        {form.factUnit > 0 ? (
          <>
            조회기간은 이 사업장 기준 <b>최대 {maxRangeDaysFor(form.factUnit)}일</b>입니다
            (사업장마다 데이터량이 달라 상한이 다릅니다). 조회는 한 번에 전체를 가져와
            {PAGE_SIZE}행씩 나눠 보여줍니다 — 페이지를 넘겨도 다시 조회하지 않습니다.
          </>
        ) : (
          <>생산사업장을 먼저 선택하세요. 사업장에 따라 조회기간 상한이 달라집니다.</>
        )}{" "}
        기종·납품거래처·프로젝트는 원화면 SP가 조건으로 쓰지 않거나 데이터가 없어 제공하지
        않습니다.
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
            {/* ★ 상한에 닿았으면 총건수를 단정하지 않는다(S-10).
                "총 N건"이라고 써 버리면 실제로는 그보다 많은데도 N건으로 읽힌다.
                추정치를 만들어 내지 않고, 모른다는 사실과 이유를 그대로 적는다. */}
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
              금액 {data.totals.amt.toLocaleString("ko-KR")}
            </span>
            {data.totalsPartial && (
              <span className="text-amber-700">(합계는 표시분 기준입니다)</span>
            )}
            <span className="ml-auto flex items-center gap-2">
              {/* 페이지 이동은 **서버를 부르지 않는다** — 받은 스냅샷 안에서만 움직인다.
                  여기서 runSearch 를 부르면 S-10 이전 방식으로 되돌아간다. */}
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
          <RowsGrid rows={pageRows} showInternal={showInternal} />
        </>
      )}
    </div>
  );
}
