"use client";
import { useState } from "react";
import { CARD_CLS, STATUS_META } from "../_lib/ui";
import type { LocationGroup } from "../_lib/api";
import ProcCard from "./ProcCard";

export default function LocationSection({ location }: { location: LocationGroup }) {
  // 초기 접힘 — 호기 선택 직후엔 헤더(로케이션명·상태·N/M)만 보이고 클릭 시 펼침
  const [open, setOpen] = useState(false);
  const meta = STATUS_META[location.status];
  return (
    <div className={CARD_CLS}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2.5 rounded-t-xl bg-gradient-to-b from-[#2d6bd0] to-[#245bb5] px-3.5 py-2.5 text-left"
      >
        <span className="text-[12.5px] font-extrabold text-white">
          관리공정(로케이션) : {location.procLocName}
        </span>
        <span
          className="rounded px-2 py-0.5 text-[10.5px] font-extrabold"
          style={{ backgroundColor: meta.bg, color: meta.fg }}
        >
          {meta.label}
        </span>
        <span className="text-[11.5px] font-bold text-[#cfe0fa]">
          공정진행 {location.done} / {location.total}
        </span>
        <span className="ml-auto text-[11px] text-[#cfe0fa]">{open ? "▲" : "▼"}</span>
      </button>
      {open && (
        <div className="flex items-center gap-2 overflow-x-auto p-3">
          {location.procs.map((proc, i) => (
            <div key={`${proc.procTypeSeq}-${i}`} className="flex items-center gap-2">
              {i > 0 && <span className="text-[14px] text-[#2456c7]">→</span>}
              <ProcCard proc={proc} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
