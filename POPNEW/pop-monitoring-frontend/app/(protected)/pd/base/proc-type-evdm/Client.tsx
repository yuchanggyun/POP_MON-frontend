"use client";
// app/(protected)/pd/base/proc-type-evdm/Client.tsx
// 공정흐름유형등록_evdm (2002658) — 마스터-디테일 조회.
//
// 다른 PD 화면과 달리 공용 QueryScreen 을 쓰지 않는다. 이 화면은 조회가 2단계이고
// (유형 선택 → 그 유형의 공정 순서), 두 SP·두 ServiceSeq 를 탄다.
//
// ★ 디테일은 정렬 UI를 주지 않는다 — SP에 `ORDER BY A.ProcNo, B.ProcName`이 있고
//   공정번호 순서가 업무 의미를 갖는다. 웹이 다시 정렬하면 원본과 다른 화면이 된다.

import { useCallback, useEffect, useState } from "react";
import { fetchPdRows, type QueryRow } from "../../_shared/api";
import { resolveColumns } from "../../_shared/columns";
import { formatCell, formatCount } from "../../_shared/format";
import type { ColumnSpec } from "../../_shared/types";

const MASTER_LIMIT = 500;

export interface Props {
  masterColumns: ColumnSpec[];
  detailColumns: ColumnSpec[];
}

function Grid({
  rows,
  columns,
  onRowClick,
  selectedKey,
  rowKey,
}: {
  rows: QueryRow[];
  columns: ColumnSpec[];
  onRowClick?: (row: QueryRow) => void;
  selectedKey?: string;
  rowKey?: (row: QueryRow) => string;
}) {
  return (
    <div className="min-h-0 flex-1 overflow-auto rounded border border-zinc-200 bg-white">
      <table className="w-full border-collapse text-sm">
        <thead className="sticky top-0 bg-zinc-100">
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                className="whitespace-nowrap border-b border-zinc-200 px-2 py-1.5 text-left font-semibold"
              >
                {c.caption}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => {
            const k = rowKey?.(row);
            const selected = k !== undefined && k === selectedKey;
            return (
              <tr
                key={k ?? i}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`${onRowClick ? "cursor-pointer hover:bg-blue-50" : ""} ${
                  selected ? "bg-blue-100" : "odd:bg-white even:bg-zinc-50"
                }`}
              >
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className={`whitespace-nowrap border-b border-zinc-100 px-2 py-1 ${
                      c.align === "right" ? "text-right tabular-nums" : ""
                    }`}
                  >
                    {formatCell(row[c.key])}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function ProcTypeEvdmClient({
  masterColumns,
  detailColumns,
}: Props) {
  const [procTypeName, setProcTypeName] = useState("");
  const [masters, setMasters] = useState<QueryRow[] | null>(null);
  const [masterLoading, setMasterLoading] = useState(false);
  const [masterError, setMasterError] = useState<string | null>(null);

  const [selected, setSelected] = useState<QueryRow | null>(null);
  const [details, setDetails] = useState<QueryRow[] | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const searchMasters = useCallback(async () => {
    setMasterLoading(true);
    setMasterError(null);
    // 유형을 다시 조회하면 이전 선택의 디테일은 의미가 없다 — 같이 지운다
    setSelected(null);
    setDetails(null);
    try {
      const params = new URLSearchParams();
      if (procTypeName.trim()) params.set("procTypeName", procTypeName.trim());
      setMasters(await fetchPdRows("/api/pd/proc-type/evdm/list", params));
    } catch (e) {
      setMasters(null);
      setMasterError(e instanceof Error ? e.message : "조회 실패");
    } finally {
      setMasterLoading(false);
    }
  }, [procTypeName]);

  // 첫 진입에 유형 목록을 한 번 불러 둔다 — 이 화면은 유형을 골라야 시작된다
  useEffect(() => {
    void searchMasters();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectMaster = useCallback(async (row: QueryRow) => {
    setSelected(row);
    setDetailLoading(true);
    setDetailError(null);
    try {
      const params = new URLSearchParams({
        procTypeSeq: String(row.ProcTypeSeq ?? ""),
      });
      setDetails(await fetchPdRows("/api/pd/proc-type/evdm/detail", params));
    } catch (e) {
      setDetails(null);
      setDetailError(e instanceof Error ? e.message : "디테일 조회 실패");
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const shownMasters = masters ? masters.slice(0, MASTER_LIMIT) : [];
  const masterCols = masters?.length
    ? resolveColumns({ columns: masterColumns }, masters)
    : [];
  const detailCols = details?.length
    ? resolveColumns({ columns: detailColumns }, details)
    : [];

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <header className="flex flex-wrap items-end gap-3">
        <h1 className="text-lg font-bold">공정흐름유형등록_evdm (조회)</h1>
        <label className="text-sm">
          공정흐름유형명
          <input
            type="text"
            maxLength={80}
            className="ml-1 w-48 rounded border px-2 py-1"
            value={procTypeName}
            onChange={(e) => setProcTypeName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void searchMasters();
            }}
          />
        </label>
        <button
          type="button"
          onClick={() => void searchMasters()}
          disabled={masterLoading}
          className="rounded bg-zinc-800 px-4 py-1.5 text-sm text-white disabled:opacity-50"
        >
          {masterLoading ? "조회 중..." : "조회"}
        </button>
      </header>

      <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
        조회 전용입니다. 유형을 선택하면 공정 순서가 나옵니다 — 공정번호 순서는 원본 SP 정렬을 보존합니다.
      </div>

      {masterError && (
        <div className="flex items-center gap-2 rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">
          <span>{masterError}</span>
          <button type="button" onClick={() => void searchMasters()} className="underline">
            재시도
          </button>
        </div>
      )}

      {masters && masters.length > MASTER_LIMIT && (
        <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          전체 {formatCount(masters.length)}개 유형 중 {formatCount(MASTER_LIMIT)}개만 표시했습니다 —
          유형명을 입력해 좁히세요.
        </div>
      )}

      <div className="flex min-h-0 flex-1 gap-3">
        <section className="flex min-h-0 w-2/5 flex-col gap-1">
          <h2 className="text-sm font-semibold text-zinc-600">
            공정흐름유형 {masters ? `(${formatCount(masters.length)})` : ""}
          </h2>
          {masters && masters.length === 0 && !masterError ? (
            <div className="rounded border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-500">
              조회 결과 없음
            </div>
          ) : (
            <Grid
              rows={shownMasters}
              columns={masterCols}
              onRowClick={(r) => void selectMaster(r)}
              rowKey={(r) => String(r.ProcTypeSeq)}
              selectedKey={selected ? String(selected.ProcTypeSeq) : undefined}
            />
          )}
        </section>

        <section className="flex min-h-0 w-3/5 flex-col gap-1">
          <h2 className="text-sm font-semibold text-zinc-600">
            공정 순서
            {selected ? ` — ${formatCell(selected.ProcTypeName)}` : " (유형을 선택하세요)"}
            {details ? ` (${formatCount(details.length)})` : ""}
          </h2>
          {detailError && (
            <div className="rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">
              {detailError}
            </div>
          )}
          {detailLoading && (
            <div className="rounded border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-500">
              조회 중...
            </div>
          )}
          {!detailLoading && details && details.length === 0 && (
            <div className="rounded border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-500">
              이 유형에 등록된 공정이 없습니다
            </div>
          )}
          {!detailLoading && details && details.length > 0 && (
            <Grid rows={details} columns={detailCols} />
          )}
        </section>
      </div>

      <footer className="text-xs text-zinc-500">
        원본 화면 PgmSeq 2002658 · 마스터 <code>_SPDProcTypeQuery</code>(svc 929) ·
        디테일 <code>evdm_SPDProcTypeSubQuery</code>(svc 2000209)
      </footer>
    </div>
  );
}
