"use client";
// 요청자 선택 — 사원 코드헬프는 2,936건/1.75초라 콤보로 못 쓴다.
// 키워드 입력 → 디바운스 300ms → 검색 → 목록에서 선택(empSeq 확정) 방식.
import { useEffect, useRef, useState } from "react";
import { fetchEmps, type EmpRow } from "../_lib/api";

const DEBOUNCE_MS = 300;

export default function EmpPicker({
  empSeq,
  empLabel,
  onPick,
}: {
  empSeq: number;
  empLabel: string;
  onPick: (empSeq: number, label: string) => void;
}) {
  const [keyword, setKeyword] = useState("");
  const [options, setOptions] = useState<EmpRow[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 빈 키워드일 때의 초기화는 입력 핸들러에서 처리한다(effect 내 직접 setState 금지).
  const onKeywordChange = (v: string) => {
    setKeyword(v);
    if (v.trim().length === 0) {
      setOptions([]);
      setErr(null);
      setOpen(false);
    }
  };

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    const kw = keyword.trim();
    if (kw.length === 0) return;
    timer.current = setTimeout(() => {
      setBusy(true);
      setErr(null);
      fetchEmps(kw)
        .then((r) => {
          setOptions(r.slice(0, 50));
          setOpen(true);
        })
        .catch((e: unknown) =>
          setErr(e instanceof Error ? e.message : "사원 검색 실패"),
        )
        .finally(() => setBusy(false));
    }, DEBOUNCE_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [keyword]);

  return (
    <span className="relative inline-flex items-center gap-1">
      <input
        type="text"
        className="w-36 rounded border px-2 py-1"
        placeholder={empSeq > 0 ? empLabel : "사원명 검색"}
        value={keyword}
        onChange={(e) => onKeywordChange(e.target.value)}
        onFocus={() => options.length > 0 && setOpen(true)}
      />
      {empSeq > 0 && (
        <button
          type="button"
          title="선택 해제"
          className="text-xs text-zinc-400 hover:text-zinc-700"
          onClick={() => {
            onPick(0, "");
            onKeywordChange("");
          }}
        >
          ✕
        </button>
      )}
      {busy && <span className="text-xs text-zinc-400">검색…</span>}
      {err && <span className="text-xs text-red-600">{err}</span>}

      {open && options.length > 0 && (
        <ul className="absolute top-full left-0 z-20 mt-1 max-h-60 w-64 overflow-auto rounded border border-zinc-300 bg-white shadow">
          {options.map((o) => (
            <li key={o.empSeq}>
              <button
                type="button"
                className="w-full px-2 py-1 text-left text-sm hover:bg-amber-50"
                onClick={() => {
                  onPick(o.empSeq, o.empName ?? "");
                  setKeyword("");
                  setOpen(false);
                }}
              >
                {o.empName}
                <span className="ml-2 text-xs text-zinc-400">{o.deptName}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}
