"use client";
// 코드도움(lookup) 기반 소량 콤보 — CodeCombo(UMinor/SMinor 전용)와 동일한 UI지만
// 데이터 소스가 `GET /api/svc/lookup/:code` 다. minor 코드가 아닌 마스터
// (예: 사업부문 `_TDABizUnit` → code="bizunit")를 고정 콤보로 표시할 때 쓴다.
import { useEffect, useState } from "react";
import {
  fetchLookup,
  type LookupCode,
  type LookupItem,
  type LookupParams,
} from "../../_lib/lookup";

export default function LookupCombo({
  code,
  valueSeq,
  onChange,
  params,
  disabled = false,
  includeBlank = true,
  blankLabel = "(선택)",
  width = 160,
}: {
  code: LookupCode;
  valueSeq: number;
  onChange: (seq: number, name: string) => void;
  /** 코드별 고정 파라미터 오버라이드(예: costtype 부대비 변형 param2='0') */
  params?: LookupParams;
  disabled?: boolean;
  includeBlank?: boolean;
  blankLabel?: string;
  width?: number;
}) {
  const [options, setOptions] = useState<LookupItem[]>([]);
  const [err, setErr] = useState<string | null>(null);

  // params 는 객체라 매 렌더 새 참조일 수 있으므로 값으로 안정화
  const paramsKey = JSON.stringify(params ?? {});
  useEffect(() => {
    let alive = true;
    // 에러 초기화는 응답 콜백에서(효과 본문 동기 setState 금지 — react-hooks/set-state-in-effect)
    fetchLookup(code, "", params)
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, paramsKey]);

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
