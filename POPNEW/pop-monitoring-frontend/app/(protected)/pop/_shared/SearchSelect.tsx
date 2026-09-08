// app/(protected)/pop/_shared/SearchSelect.tsx
// 검색형 드롭다운 — 원화면 코드헬프 팝업 대체 (스펙 §0 사용자 결정).
// 타이핑 필터 + 키보드 내비(↑↓/Enter/Esc) + ARIA(combobox/listbox), (전체) 해제, 외부 클릭 닫힘.
// 리스트는 body 포털 + fixed 오버레이로 렌더 — 조회조건 박스/그리드 컨테이너의 overflow에 잘리지 않는다
// (2026-07-22 사용자 요청: 화면6 조회조건에서 인라인 리스트가 컨테이너에 클리핑되는 실사고).

"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "../_meta-crud/meta-theme.css";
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
  // 포털 리스트의 뷰포트 좌표 (fixed). openUp=아래 공간 부족 시 위로 전개.
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const [openUp, setOpenUp] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const listboxId = useId();

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      // 포털 리스트는 rootRef 밖(body)에 있으므로 양쪽 다 확인해야 리스트 내부 클릭이 닫히지 않는다.
      if (rootRef.current?.contains(t) || listRef.current?.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  // 열려 있는 동안 트리거 위치 추적 — 컨테이너 스크롤/리사이즈에도 팝업이 따라간다.
  useLayoutEffect(() => {
    if (!open) return;
    const LIST_MAX = 260;
    const update = () => {
      const r = triggerRef.current?.getBoundingClientRect();
      if (!r) return;
      const spaceBelow = window.innerHeight - r.bottom;
      const openUp = spaceBelow < LIST_MAX + 16 && r.top > LIST_MAX + 16;
      // openUp이면 top=트리거 상단, translateY(-100%)로 하단 앵커(실높이 무관 밀착).
      setPos({
        top: openUp ? r.top - 1 : r.bottom + 1,
        left: r.left,
        width: r.width,
      });
      setOpenUp(openUp);
    };
    update();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [open]);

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
        className="pmx-control flex w-full items-center text-left"
      >
        <span className={`truncate ${selected ? "" : "text-[var(--pmx-faint)]"}`}>
          {selected ? selected.name : placeholder}
        </span>
        <span className="ml-auto pl-1 text-[9px] text-[var(--pmx-muted)]">▼</span>
      </button>
      {open && pos
        ? createPortal(
        <div
          ref={listRef}
          style={{
            position: "fixed",
            top: pos.top,
            left: pos.left,
            width: pos.width,
            transform: openUp ? "translateY(-100%)" : undefined,
          }}
          className="z-[100] max-h-[260px] overflow-auto rounded-b-[4px] border border-[var(--pmx-line-strong)] border-t-2 border-t-[var(--pmx-primary)] bg-white shadow-[0_8px_24px_rgba(24,32,43,0.16)]">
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
                  className={`block w-full truncate px-2 py-[5px] text-left text-[12.5px] ${
                    isAll ? "text-[var(--pmx-muted)]" : ""
                  } ${isActive ? "bg-[var(--pmx-primary-soft)]" : ""} ${
                    isSelected ? "font-bold text-[var(--pmx-primary-hi)]" : ""
                  }`}
                >
                  {opt.name}
                </button>
              );
            })}
            {filtered.length === 0 ? (
              <p className="px-1.5 py-2 text-[12px] text-[#5c6675]">
                검색 결과 없음
              </p>
            ) : null}
          </div>
        </div>,
        document.body,
      )
        : null}
    </div>
  );
}
