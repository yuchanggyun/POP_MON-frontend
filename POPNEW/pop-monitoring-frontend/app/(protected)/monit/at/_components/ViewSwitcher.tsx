// app/(protected)/monit/at/_components/ViewSwitcher.tsx
"use client";

import Link from "next/link";
import type { AtMonitMode } from "../_hooks/useAtMonitQuery";
import { useViewRotation } from "../_hooks/useViewRotation";

const VIEWS: { key: AtMonitMode; href: string; label: string }[] = [
  { key: "today", href: "/monit/at", label: "금일" },
  { key: "live", href: "/monit/at/realtime", label: "실시간" },
  { key: "waiting", href: "/monit/at/waiting", label: "공정대기" },
  { key: "plans", href: "/monit/at/plans", label: "계획진행" },
];

function PlayIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M3.2 1.6v8.8L10.4 6 3.2 1.6z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="currentColor"
      aria-hidden="true"
    >
      <rect x="2" y="1.6" width="2.8" height="8.8" rx="0.7" />
      <rect x="7.2" y="1.6" width="2.8" height="8.8" rx="0.7" />
    </svg>
  );
}

/**
 * 금일 | 실시간 | 공정대기 | 계획진행 뷰 전환 pill + 전광판 자동 순환(15초) 컨트롤.
 * 공유 TopBar(수정 금지) 바로 아래 페이지 레벨에 배치한다.
 * pill 클릭 시 즉시 이동(페이지 리마운트로 타이머 자연 리셋),
 * 재생/일시정지 토글은 sessionStorage로 뷰 전환 간 유지된다.
 */
export default function ViewSwitcher({ active }: { active: AtMonitMode }) {
  const { paused, secondsLeft, togglePaused } = useViewRotation(active);

  return (
    <div className="flex items-center justify-end gap-2 px-5 pt-3">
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

      {/* 남은 초 카운트다운 (일시정지 시 대시) — 폭 고정으로 레이아웃 흔들림 방지 */}
      <span
        data-testid="rotation-countdown"
        className="w-8 text-right text-[13px] font-semibold tabular-nums text-slate-400"
      >
        {paused ? "–" : `${secondsLeft}s`}
      </span>

      <button
        type="button"
        onClick={togglePaused}
        aria-label={paused ? "자동 순환 재생" : "자동 순환 일시정지"}
        aria-pressed={paused}
        data-testid="rotation-toggle"
        className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-[0_1px_2px_rgba(15,23,42,0.06)] transition-colors hover:bg-slate-100 hover:text-slate-700"
      >
        {paused ? <PlayIcon /> : <PauseIcon />}
      </button>
    </div>
  );
}
