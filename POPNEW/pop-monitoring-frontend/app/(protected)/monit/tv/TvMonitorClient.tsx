// app/(protected)/monit/tv/TvMonitorClient.tsx
"use client";

import { useEffect, useRef, useState } from "react";

const PAGES = [
  "/monit/cp/realtime/grid",
  "/monit/cp/daily/grid",
  "/monit/cp/daily/grid/status",
];

const CYCLE_INTERVAL = 5000; // 5초

export default function TvMonitorClient() {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const indexRef = useRef(0);
  const startTimeRef = useRef(Date.now());

  useEffect(() => {
    indexRef.current = currentIndex;
  }, [currentIndex]);

  // 페이지 순환
  useEffect(() => {
    const t = setInterval(() => {
      const next = (indexRef.current + 1) % PAGES.length;
      indexRef.current = next;
      setCurrentIndex(next);
      startTimeRef.current = Date.now();
    }, CYCLE_INTERVAL);

    return () => clearInterval(t);
  }, []);

  // 프로그레스 바 애니메이션
  useEffect(() => {
    let rafId: number;

    const updateProgress = () => {
      const elapsed = Date.now() - startTimeRef.current;
      const pct = Math.min((elapsed / CYCLE_INTERVAL) * 100, 100);
      setProgress(pct);
      rafId = requestAnimationFrame(updateProgress);
    };

    rafId = requestAnimationFrame(updateProgress);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-slate-900">
      {/* 상단 프로그레스 바 */}
      <div className="absolute top-0 left-0 z-10 h-1 w-full bg-white/20">
        <div
          className="h-full bg-blue-500"
          style={{ width: `${progress}%` }}
        />
      </div>

      {PAGES.map((page, idx) => (
        <iframe
          key={page}
          src={page}
          className={`absolute inset-0 h-full w-full border-0 transition-opacity duration-300 ${
            idx === currentIndex ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
          title={`monitor-${idx}`}
        />
      ))}

      {/* 페이지 인디케이터 */}
      <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-2">
        {PAGES.map((_, idx) => (
          <div
            key={idx}
            className={`h-2 w-2 rounded-full transition-colors ${
              idx === currentIndex ? "bg-white" : "bg-white/30"
            }`}
          />
        ))}
      </div>
    </div>
  );
}
