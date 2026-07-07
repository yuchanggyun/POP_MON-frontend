// app/(protected)/pop/_shared/SearchSelect.tsx
// 검색형 드롭다운 — 원화면 코드헬프 팝업 대체 (스펙 §0 사용자 결정).
// 타이핑으로 목록 필터, (전체) 선택 해제 지원, 외부 클릭 시 닫힘.

"use client";

import { useEffect, useRef, useState } from "react";
import type { LookupItem } from "./procFlowApi";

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
  const rootRef = useRef<HTMLDivElement>(null);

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

  return (
    <div ref={rootRef} className="relative" style={{ width }}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setOpen((v) => !v);
          setFilter("");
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
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="검색…"
            className="sticky top-0 h-[26px] w-full border-b border-[#c3c9d1] bg-[#f7f9fb] px-1.5 text-[12px] outline-none"
          />
          <button
            type="button"
            onClick={() => {
              onChange(0);
              setOpen(false);
            }}
            className="block w-full px-1.5 py-1 text-left text-[12px] text-[#5b6470] hover:bg-[#eaf3fb]"
          >
            (전체)
          </button>
          {filtered.map((i) => (
            <button
              key={i.seq}
              type="button"
              onClick={() => {
                onChange(i.seq);
                setOpen(false);
              }}
              className={`block w-full truncate px-1.5 py-1 text-left text-[12px] hover:bg-[#eaf3fb] ${
                i.seq === value ? "bg-[#dce7f3] font-bold" : ""
              }`}
            >
              {i.name}
            </button>
          ))}
          {filtered.length === 0 ? (
            <p className="px-1.5 py-2 text-[12px] text-[#8a93a0]">
              검색 결과 없음
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
