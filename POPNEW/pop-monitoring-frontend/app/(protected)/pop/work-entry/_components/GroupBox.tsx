// app/(protected)/pop/work-entry/_components/GroupBox.tsx
// ERP 그룹박스 재현: "○ 타이틀" (파란 링) + 테두리 패널

import type { ReactNode } from "react";

export function GroupBox({
  title,
  children,
  className = "",
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`flex min-h-0 flex-col border border-[#b6bcc4] bg-white ${className}`}
    >
      <header className="flex shrink-0 items-center gap-1.5 border-b border-[#d7dbe0] bg-[#fbfcfd] px-2 py-1">
        <span
          aria-hidden
          className="inline-block h-2.5 w-2.5 rounded-full border-[3px] border-[#1e6ad4]"
        />
        <h2 className="text-[13px] font-bold text-[#1b2430]">{title}</h2>
      </header>
      <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
    </section>
  );
}
