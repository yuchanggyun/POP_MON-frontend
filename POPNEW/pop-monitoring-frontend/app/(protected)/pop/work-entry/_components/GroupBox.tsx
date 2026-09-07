// app/(protected)/pop/work-entry/_components/GroupBox.tsx
"use client";
// ERP 그룹박스 재현: "○ 타이틀" (파란 링) + 테두리 패널

import type { ReactNode } from "react";
import { useT } from "../_lib/terms";

export function GroupBox({
  title,
  children,
  className = "",
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  const t = useT();
  return (
    <section
      className={`flex min-h-0 flex-col border border-[#78838f] bg-white ${className}`}
    >
      <header className="flex shrink-0 items-center gap-1.5 border-b border-[#78838f] bg-[#eef2f5] px-2 py-1">
        <span
          aria-hidden
          className="inline-block h-2.5 w-2.5 rounded-full border-[3px] border-[#1e5fa8]"
        />
        <h2 className="text-[13px] font-bold text-[#18202b]">{t(title)}</h2>
      </header>
      <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
    </section>
  );
}
