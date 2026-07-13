// app/(protected)/monit/hed/_components/FitScreen.tsx
"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

const BASE_W = 1920; // 1920 설계 레이아웃 기준

/**
 * 4K 사이니지용 fit-to-screen 래퍼 — 1920 설계 콘텐츠를 스크롤 없이
 * 화면(가로/세로 중 타이트한 쪽)에 꼭 맞게 확대. transform은 레이아웃에
 * 영향이 없어 scrollHeight로 원본 높이를 안정적으로 측정할 수 있다.
 */
export default function FitScreen({ children }: { children: ReactNode }) {
  const contentRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const update = () => {
      const naturalH = contentRef.current?.scrollHeight || 1080;
      const s = Math.min(
        window.innerWidth / BASE_W,
        window.innerHeight / naturalH,
      );
      setScale(s > 0 ? s : 1);
    };
    update();
    window.addEventListener("resize", update);
    const ro = new ResizeObserver(update);
    if (contentRef.current) ro.observe(contentRef.current);
    return () => {
      window.removeEventListener("resize", update);
      ro.disconnect();
    };
  }, []);

  return (
    <div className="h-screen overflow-hidden bg-[#0b1526]">
      <div
        ref={contentRef}
        className="mx-auto origin-top"
        style={{ width: BASE_W, transform: `scale(${scale})` }}
      >
        {children}
      </div>
    </div>
  );
}
