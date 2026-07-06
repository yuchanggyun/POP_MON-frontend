// app/(protected)/monit/at/_components/ViewSwitcher.tsx
"use client";

import Link from "next/link";
import type { AtMonitMode } from "../_hooks/useAtMonitQuery";

const VIEWS: { key: AtMonitMode; href: string; label: string }[] = [
  { key: "today", href: "/monit/at", label: "금일" },
  { key: "live", href: "/monit/at/realtime", label: "실시간" },
  { key: "waiting", href: "/monit/at/waiting", label: "공정대기" },
];

/**
 * 금일 | 실시간 | 공정대기 뷰 전환 pill.
 * 공유 TopBar(수정 금지) 바로 아래 페이지 레벨에 배치한다.
 */
export default function ViewSwitcher({ active }: { active: AtMonitMode }) {
  return (
    <div className="flex justify-end px-5 pt-3">
      <nav
        aria-label="AT 모니터링 뷰 전환"
        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white p-1 shadow-[0_1px_2px_rgba(15,23,42,0.06)]"
      >
        {VIEWS.map((view) => {
          const isActive = view.key === active;
          return (
            <Link
              key={view.key}
              href={view.href}
              aria-current={isActive ? "page" : undefined}
              className={`rounded-full px-4 py-1.5 text-[13px] font-bold transition-colors ${
                isActive
                  ? "bg-slate-900 text-white"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-700"
              }`}
            >
              {view.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
