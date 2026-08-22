"use client";
// 대용량 코드도움 검색팝업 필드 — 원화면 CODEHELP(돋보기) 재현.
// NAME 표시 input + 돋보기 버튼 → 검색 모달(디바운스 300ms 서버검색 → 목록 → 선택).
// ⚠ SEQ 는 화면에 노출하지 않는다(내부값). 선택 시 onPick(seq, name, extra) 로 상위에 통지 —
//   item 처럼 extra(품명/품번/규격)를 함께 넘겨 상위가 다필드 자동채움할 수 있게 한다.
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { fetchLookup, type LookupCode, type LookupItem, type LookupParams } from "../../_lib/lookup";

const DEBOUNCE_MS = 300;

export default function CodeHelpInput({
  code,
  valueSeq,
  valueName,
  onPick,
  params,
  disabled = false,
  placeholder,
}: {
  code: LookupCode;
  valueSeq: number;
  valueName: string;
  onPick: (seq: number, name: string, extra?: Record<string, unknown>) => void;
  params?: LookupParams;
  disabled?: boolean;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [items, setItems] = useState<LookupItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // params 는 객체라 매 렌더 새 참조일 수 있으므로 값으로 안정화(deps 는 단순 식만 허용)
  const paramsKey = JSON.stringify(params ?? {});
  const runSearch = useCallback(
    (kw: string) => {
      setBusy(true);
      setErr(null);
      fetchLookup(code, kw, params)
        .then((rows) => {
          setItems(rows);
          setActive(0);
        })
        .catch((e: unknown) =>
          setErr(e instanceof Error ? e.message : "검색 실패"),
        )
        .finally(() => setBusy(false));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [code, paramsKey],
  );

  // 모달 열릴 때 초기 조회(전체 상한) + 검색 인풋 포커스
  useEffect(() => {
    if (!open) return;
    setKeyword("");
    runSearch("");
    const id = setTimeout(() => inputRef.current?.focus(), 0);
    return () => clearTimeout(id);
  }, [open, runSearch]);

  // 디바운스 검색 — 모달이 열려 있을 때만
  useEffect(() => {
    if (!open) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => runSearch(keyword), DEBOUNCE_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [keyword, open, runSearch]);

  // ESC 닫힘
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const pick = (it: LookupItem) => {
    onPick(it.seq, it.name ?? "", it.extra);
    setOpen(false);
  };

  const onListKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const it = items[active];
      if (it) pick(it);
    }
  };

  return (
    <span className="relative inline-flex items-center gap-1">
      <input
        type="text"
        readOnly
        disabled={disabled}
        className="w-40 cursor-pointer rounded border border-zinc-300 bg-white px-2 py-1 text-sm read-only:bg-zinc-50 disabled:cursor-not-allowed disabled:bg-zinc-100"
        placeholder={placeholder ?? "코드도움"}
        value={valueSeq > 0 ? valueName : ""}
        onClick={() => !disabled && setOpen(true)}
        title={valueSeq > 0 ? valueName : undefined}
      />
      {valueSeq > 0 && !disabled && (
        <button
          type="button"
          title="선택 해제"
          className="text-xs text-zinc-400 hover:text-zinc-700"
          onClick={() => onPick(0, "")}
        >
          ✕
        </button>
      )}
      <button
        type="button"
        disabled={disabled}
        title="코드도움 검색"
        aria-label="코드도움 검색"
        className="rounded border border-zinc-300 px-1.5 py-1 text-sm hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50"
        onClick={() => setOpen(true)}
      >
        🔍
      </button>

      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-[200] flex items-start justify-center bg-black/30 p-4 pt-24"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="코드도움 검색"
              className="flex max-h-[70vh] w-[420px] max-w-full flex-col overflow-hidden rounded-md border border-zinc-300 bg-white shadow-xl"
            >
              <div className="flex items-center gap-2 border-b border-zinc-200 p-2">
                <input
                  ref={inputRef}
                  type="text"
                  className="w-full rounded border border-zinc-300 px-2 py-1.5 text-sm outline-none focus:border-blue-400"
                  placeholder="검색어 입력…"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  onKeyDown={onListKeyDown}
                />
                <button
                  type="button"
                  className="shrink-0 rounded px-2 py-1 text-sm text-zinc-500 hover:bg-zinc-100"
                  onClick={() => setOpen(false)}
                >
                  닫기
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-auto" onKeyDown={onListKeyDown}>
                {busy && (
                  <p className="px-3 py-2 text-sm text-zinc-400">검색 중…</p>
                )}
                {err && (
                  <p className="px-3 py-2 text-sm text-red-600">{err}</p>
                )}
                {!busy && !err && items.length === 0 && (
                  <p className="px-3 py-2 text-sm text-zinc-400">검색 결과 없음</p>
                )}
                <ul>
                  {items.map((it, idx) => (
                    <li key={`${it.seq}-${idx}`}>
                      <button
                        type="button"
                        className={`block w-full px-3 py-1.5 text-left text-sm ${
                          idx === active ? "bg-blue-50" : "hover:bg-zinc-50"
                        }`}
                        onMouseEnter={() => setActive(idx)}
                        onClick={() => pick(it)}
                      >
                        {it.name ?? "(이름없음)"}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </span>
  );
}
