"use client";
// AS 분류 종속콤보(대1/중2/소3) — 상위 선택(parentSeq)이 바뀌면 하위 목록을 재조회한다.
// level>1 인데 parentSeq 가 없으면 비활성(선택 불가) — 상위부터 골라야 한다.
import { useEffect, useState } from "react";
import { fetchSiasClass, type LookupItem } from "../../_lib/lookup";

export default function DependentCombo({
  level,
  parentSeq,
  valueSeq,
  onChange,
  disabled = false,
  includeBlank = true,
  blankLabel = "(선택)",
  width = 160,
}: {
  level: 1 | 2 | 3;
  parentSeq?: number;
  valueSeq: number;
  onChange: (seq: number, name: string) => void;
  disabled?: boolean;
  includeBlank?: boolean;
  blankLabel?: string;
  width?: number;
}) {
  const [options, setOptions] = useState<LookupItem[]>([]);
  const [err, setErr] = useState<string | null>(null);

  // 상위 필요 여부 — level 1 은 상위 없음, 2/3 은 parentSeq 필수
  const needsParent = level > 1;
  const parentReady = !needsParent || (parentSeq !== undefined && parentSeq > 0);

  useEffect(() => {
    // 효과 본문 동기 setState 금지(react-hooks/set-state-in-effect) — 상위 미선택 시
    // 목록 비우기는 렌더 파생값(shownOptions)으로 처리하고, 여기선 fetch 만 한다.
    if (!parentReady) return;
    let alive = true;
    fetchSiasClass(level, needsParent ? parentSeq : undefined)
      .then((rows) => {
        if (alive) {
          setOptions(rows);
          setErr(null);
        }
      })
      .catch((e: unknown) => {
        if (alive) setErr(e instanceof Error ? e.message : "분류 로드 실패");
      });
    return () => {
      alive = false;
    };
  }, [level, parentSeq, needsParent, parentReady]);

  // 상위 미선택이면 이전 목록을 보여주지 않는다(종속 무결성 — 파생값이라 재렌더에 안전)
  const shownOptions = parentReady ? options : [];

  return (
    <span className="inline-flex items-center gap-1">
      <select
        disabled={disabled || !parentReady}
        className="rounded border border-zinc-300 bg-white px-2 py-1 text-sm disabled:cursor-not-allowed disabled:bg-zinc-100"
        style={{ width }}
        value={valueSeq > 0 ? String(valueSeq) : ""}
        onChange={(e) => {
          const seq = Number(e.target.value) || 0;
          const opt = shownOptions.find((o) => o.seq === seq);
          onChange(seq, opt?.name ?? "");
        }}
      >
        {includeBlank && (
          <option value="">{parentReady ? blankLabel : "상위 선택 필요"}</option>
        )}
        {shownOptions.map((o) => (
          <option key={o.seq} value={String(o.seq)}>
            {o.name ?? ""}
          </option>
        ))}
      </select>
      {err && <span className="text-xs text-red-600">{err}</span>}
    </span>
  );
}
