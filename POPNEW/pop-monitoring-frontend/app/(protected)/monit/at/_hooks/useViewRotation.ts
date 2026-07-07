// app/(protected)/monit/at/_hooks/useViewRotation.ts
"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { AtMonitMode } from "./useAtMonitQuery";

/** 공장 전광판 자동 순환 주기: 금일 → 실시간 → 공정대기 → 계획진행 → 금일 … */
export const ROTATION_SECONDS = 15;

/** 일시정지 상태를 라우트 전환 간 유지하기 위한 sessionStorage 키 */
const PAUSE_STORAGE_KEY = "atMonitRotationPaused";

const NEXT_HREF: Record<AtMonitMode, string> = {
  today: "/monit/at/realtime",
  live: "/monit/at/waiting",
  waiting: "/monit/at/plans",
  plans: "/monit/at",
};

function readPaused(): boolean {
  try {
    return sessionStorage.getItem(PAUSE_STORAGE_KEY) === "1";
  } catch {
    return false; // 저장 불가 환경(시크릿 등) → 기본 자동 순환
  }
}

function writePaused(paused: boolean) {
  try {
    sessionStorage.setItem(PAUSE_STORAGE_KEY, paused ? "1" : "0");
  } catch {
    // 저장 실패 시 탭 내 상태만 유지 (자동 순환 동작에는 영향 없음)
  }
}

/**
 * 4개 뷰(금일/실시간/공정대기/계획진행) 15초 자동 순환 훅.
 * - 만료 시 router.replace로 다음 뷰 이동 (히스토리 오염 방지 — push 금지)
 * - 라우트가 바뀌면 페이지(Client)가 리마운트되므로 타이머는 항상 처음부터
 *   시작한다. pill 수동 클릭(Link) 역시 같은 원리로 자연히 리셋된다.
 * - document.hidden(탭 비활성) 시 순환 정지, 복귀 시 15초부터 재개
 *   (useAtMonitQuery의 hidden 자동갱신 정지 관례와 동일)
 * - 일시정지 토글은 sessionStorage로 뷰 전환 간 유지 (기본값: 자동 순환 ON)
 */
export function useViewRotation(active: AtMonitMode) {
  const router = useRouter();
  // SSR 하이드레이션 불일치 방지: 기본 재생으로 렌더 후 마운트 시점에 복원
  const [paused, setPaused] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(ROTATION_SECONDS);

  useEffect(() => {
    setPaused(readPaused());
  }, []);

  useEffect(() => {
    const onVisibility = () => setHidden(document.hidden);
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () =>
      document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  // 카운트다운 → 0초 도달 시 다음 뷰로 전환. 250ms 틱으로 초 표시 오차 최소화.
  useEffect(() => {
    if (paused || hidden) return;
    setSecondsLeft(ROTATION_SECONDS);
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      const remaining =
        ROTATION_SECONDS - Math.floor((Date.now() - startedAt) / 1000);
      if (remaining <= 0) {
        window.clearInterval(timer);
        router.replace(NEXT_HREF[active]);
        return;
      }
      setSecondsLeft(remaining);
    }, 250);
    return () => window.clearInterval(timer);
  }, [paused, hidden, active, router]);

  const togglePaused = useCallback(() => {
    const next = !paused;
    setPaused(next);
    writePaused(next);
  }, [paused]);

  return { paused, secondsLeft, togglePaused };
}
