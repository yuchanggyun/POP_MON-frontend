"use client";
// app/(protected)/pd/_shared/QueryScreen.tsx
// PD 조회화면 공용 셸 — 필터바 + 조회 + 그리드 + 출처 표기.
//
// 화면 15개가 전부 "조건 넣고 조회하면 표가 나온다" 구조라 셸을 공용화하고,
// 화면별로 다른 것(입력 계약·컬럼·성능 주의)만 spec 데이터로 주입한다.

import { useCallback, useMemo, useState } from "react";
import { fetchPdRows, type QueryRow } from "./api";
import { resolveColumns } from "./columns";
import { formatCell, formatCount } from "./format";
import { buildParams, missingRequired, requireAnyOfSatisfied } from "./validate";
import type { FieldSpec, ScreenSpec } from "./types";

/**
 * 브라우저 표시 상한.
 * 원본 SP는 수만 행을 그대로 돌려주는 화면이 있다(5402는 조건 없으면 DB에서 타임아웃).
 * 전부 DOM에 그리면 브라우저가 멈추므로 자르되, **자른 사실을 반드시 표시한다**
 * — 조용한 절단은 "이게 전부"라는 오해를 만든다.
 */
const DISPLAY_LIMIT = 1000;

function fieldWidth(f: FieldSpec): string {
  if (f.width) return f.width;
  return f.kind === "text" ? "w-40" : "w-28";
}

export default function QueryScreen({ spec }: { spec: ScreenSpec }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [rows, setRows] = useState<QueryRow[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);

  const setField = useCallback((name: string, v: string) => {
    setValues((prev) => ({ ...prev, [name]: v }));
  }, []);

  const onSearch = useCallback(async () => {
    const missing = missingRequired(spec.fields, values);
    if (missing.length > 0) {
      setError(`${missing.map((f) => f.label).join(", ")}: 필수 입력입니다.`);
      return;
    }
    if (!requireAnyOfSatisfied(spec, values)) {
      setError(
        spec.requireAnyOfMessage ??
          "조회 조건을 최소 하나 입력하세요(조건 없이 조회하면 응답하지 않습니다).",
      );
      return;
    }

    setLoading(true);
    setError(null);
    const started = Date.now();
    try {
      setRows(await fetchPdRows(spec.endpoint, buildParams(spec.fields, values)));
    } catch (e) {
      setRows(null);
      setError(e instanceof Error ? e.message : "조회 실패");
    } finally {
      setElapsedMs(Date.now() - started);
      setLoading(false);
    }
  }, [spec, values]);

  const columns = useMemo(
    () => (rows && rows.length > 0 ? resolveColumns(spec, rows) : []),
    [spec, rows],
  );
  const shown = rows ? rows.slice(0, DISPLAY_LIMIT) : [];
  const truncated = rows ? rows.length - shown.length : 0;

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <header className="flex flex-wrap items-end gap-3">
        <h1 className="text-lg font-bold">{spec.title}</h1>
        {spec.fields.map((f) => (
          <label key={f.name} className="text-sm">
            {f.label}
            {f.required && <span className="text-red-600">*</span>}
            {f.kind === "check" ? (
              <input
                type="checkbox"
                className="ml-1 align-middle"
                checked={(values[f.name] ?? "") === "1"}
                onChange={(e) => setField(f.name, e.target.checked ? "1" : "")}
              />
            ) : (
              <input
                type="text"
                inputMode={f.kind === "text" ? "text" : "numeric"}
                maxLength={f.maxLength}
                className={`ml-1 rounded border px-2 py-1 ${fieldWidth(f)}`}
                value={values[f.name] ?? ""}
                placeholder={f.placeholder}
                onChange={(e) =>
                  setField(
                    f.name,
                    f.kind === "int"
                      ? e.target.value.replace(/[^\d-]/g, "")
                      : f.kind === "decimal"
                        ? e.target.value.replace(/[^\d.-]/g, "")
                        : e.target.value,
                  )
                }
              />
            )}
            {f.hint && (
              <span className="ml-1 text-xs text-zinc-500">{f.hint}</span>
            )}
          </label>
        ))}
        <button
          type="button"
          onClick={onSearch}
          disabled={loading}
          className="rounded bg-zinc-800 px-4 py-1.5 text-sm text-white disabled:opacity-50"
        >
          {loading ? "조회 중..." : "조회"}
        </button>
      </header>

      {spec.notice && (
        <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {spec.notice}
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">
          <span>{error}</span>
          <button type="button" onClick={onSearch} className="underline">
            재시도
          </button>
        </div>
      )}

      {rows && rows.length === 0 && !error && (
        <div className="rounded border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-500">
          조회 결과 없음
        </div>
      )}

      {truncated > 0 && (
        <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          전체 {formatCount(rows?.length ?? 0)}행 중 {formatCount(DISPLAY_LIMIT)}
          행만 표시했습니다 — 조건을 좁혀 조회하세요.
        </div>
      )}

      {rows && rows.length > 0 && (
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
              {shown.map((row, i) => (
                <tr key={i} className="odd:bg-white even:bg-zinc-50">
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
              ))}
            </tbody>
          </table>
        </div>
      )}

      <footer className="text-xs text-zinc-500">
        원본 화면 PgmSeq {spec.pgmSeq} · SP <code>{spec.sp}</code>
        {rows && ` · ${formatCount(rows.length)}행`}
        {elapsedMs !== null && ` · ${(elapsedMs / 1000).toFixed(1)}초`}
      </footer>
    </div>
  );
}
