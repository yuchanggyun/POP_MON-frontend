"use client";
// 고정콤보(기타코드) — UMinor/SMinor 를 MajorSeq 로 로드해 <select> 로 표시.
// 옵션이 소량(수~수십)인 코드용. 대용량 코드도움은 CodeHelpInput 을 쓴다.
import { useEffect, useState } from "react";
import { fetchCombo, type LookupItem } from "../../_lib/lookup";

export default function CodeCombo({
  table,
  major,
  valueSeq,
  onChange,
  disabled = false,
  includeBlank = true,
  blankLabel = "(선택)",
  width = 160,
}: {
  table: "U" | "S";
  major: number;
  valueSeq: number;
  onChange: (seq: number, name: string) => void;
  disabled?: boolean;
  includeBlank?: boolean;
  blankLabel?: string;
  width?: number;
}) {
  const [options, setOptions] = useState<LookupItem[]>([]);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    // 에러 초기화는 응답 콜백에서(효과 본문 동기 setState 금지 — react-hooks/set-state-in-effect)
    fetchCombo(table, major)
      .then((rows) => {
        if (alive) {
          setOptions(rows);
          setErr(null);
        }
      })
      .catch((e: unknown) => {
        if (alive) setErr(e instanceof Error ? e.message : "콤보 로드 실패");
      });
    return () => {
      alive = false;
    };
  }, [table, major]);

  return (
    <span className="inline-flex items-center gap-1">
      <select
        disabled={disabled}
        className="rounded border border-zinc-300 bg-white px-2 py-1 text-sm disabled:cursor-not-allowed disabled:bg-zinc-100"
        style={{ width }}
        value={valueSeq > 0 ? String(valueSeq) : ""}
        onChange={(e) => {
          const seq = Number(e.target.value) || 0;
          const opt = options.find((o) => o.seq === seq);
          onChange(seq, opt?.name ?? "");
        }}
      >
        {includeBlank && <option value="">{blankLabel}</option>}
        {options.map((o) => (
          <option key={o.seq} value={String(o.seq)}>
            {o.name ?? ""}
          </option>
        ))}
      </select>
      {err && <span className="text-xs text-red-600">{err}</span>}
    </span>
  );
}
