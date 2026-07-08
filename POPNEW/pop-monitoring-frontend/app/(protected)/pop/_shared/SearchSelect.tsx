// app/(protected)/pop/_shared/SearchSelect.tsx
// 검색형 드롭다운 — 원화면 코드헬프 팝업 대체 (스펙 §0 사용자 결정).
// 타이핑 필터 + 키보드 내비(↑↓/Enter/Esc) + ARIA(combobox/listbox), (전체) 해제, 외부 클릭 닫힘.

"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { LookupItem } from "./procFlowApi";

// 내비게이션 목록 선두 고정 옵션 — 선택 해제(seq 0 = 전체)
const ALL_OPTION: LookupItem = { seq: 0, name: "(전체)" };

export function SearchSelect({
  items,
  value,
  onChange,
  placeholder,
  disabled = false,
  width = 180,
}: {
  items: LookupItem[];
  value: number; // 0 = 전체(미선택)
  onChange: (seq: number) => void;
  placeholder: string;
  disabled?: boolean;
  width?: number;
}) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const listboxId = useId();

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const selected = items.find((i) => i.seq === value) ?? null;
  const lowered = filter.trim().toLowerCase();
  const filtered = lowered
    ? items.filter((i) => i.name.toLowerCase().includes(lowered))
    : items;
  // 키보드 내비 대상: [(전체), ...필터결과]. active는 항상 범위 내로 보정.
  const navOptions: LookupItem[] = [ALL_OPTION, ...filtered];
  const active = Math.min(activeIndex, navOptions.length - 1);

  const openList = () => {
    setOpen(true);
    setFilter("");
    setActiveIndex(0);
  };
  const closeList = (refocus = false) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  };
  const commit = (seq: number) => {
    onChange(seq);
    closeList(true);
  };
  const move = (delta: number) => {
    const next = Math.max(0, Math.min(navOptions.length - 1, active + delta));
    setActiveIndex(next);
    optionRefs.current[next]?.scrollIntoView({ block: "nearest" });
  };

  const onInputKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      move(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      move(-1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      commit(navOptions[active]?.seq ?? 0);
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeList(true);
    }
  };

  return (
    <div ref={rootRef} className="relative" style={{ width }}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        onClick={() => (open ? closeList() : openList())}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            openList();
          }
        }}
        className="flex h-[26px] w-full items-center border border-[#9aa3ae] bg-white px-1.5 text-[13px] disabled:bg-[#eceef1] disabled:text-[#9aa3ae]"
      >
        <span className={`truncate ${selected ? "" : "text-[#8a93a0]"}`}>
          {selected ? selected.name : placeholder}
        </span>
        <span className="ml-auto text-[10px] text-[#5b6470]">▼</span>
      </button>
      {open ? (
        <div className="absolute left-0 top-[27px] z-30 max-h-[260px] w-full overflow-auto border border-[#8d949e] bg-white shadow-lg">
          <input
            autoFocus
            role="combobox"
            aria-expanded
            aria-controls={listboxId}
            aria-activedescendant={`${listboxId}-opt-${active}`}
            aria-autocomplete="list"
            aria-label="검색"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={onInputKeyDown}
            placeholder="검색…"
            className="sticky top-0 h-[26px] w-full border-b border-[#c3c9d1] bg-[#f7f9fb] px-1.5 text-[12px] outline-none"
          />
          <div role="listbox" id={listboxId}>
            {navOptions.map((opt, idx) => {
              const isAll = idx === 0;
              const isSelected = opt.seq === value;
              const isActive = idx === active;
              return (
                <button
                  key={`${opt.seq}-${idx}`}
                  id={`${listboxId}-opt-${idx}`}
                  ref={(el) => {
                    optionRefs.current[idx] = el;
                  }}
                  role="option"
                  aria-selected={isSelected}
                  type="button"
                  tabIndex={-1}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => commit(opt.seq)}
                  className={`block w-full truncate px-1.5 py-1 text-left text-[12px] ${
                    isAll ? "text-[#5b6470]" : ""
                  } ${isActive ? "bg-[#eaf3fb]" : ""} ${
                    isSelected ? "font-bold" : ""
                  } ${isSelected && !isAll ? "bg-[#dce7f3]" : ""}`}
                >
                  {opt.name}
                </button>
              );
            })}
            {filtered.length === 0 ? (
              <p className="px-1.5 py-2 text-[12px] text-[#8a93a0]">
                검색 결과 없음
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
