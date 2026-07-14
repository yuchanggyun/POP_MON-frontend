// app/(protected)/monit/hed/_components/FitScreen.tsx
"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  /** 설계 기준 폭. 1920(기본) 또는 4K 네이티브 3840 */
  baseWidth?: number;
}

/**
 * 사이니지용 fit-to-screen 래퍼 — baseWidth 설계 콘텐츠를 스크롤 없이
 * 화면(가로/세로 중 타이트한 쪽)에 꼭 맞게 배율 조정. transform은 레이아웃에
 * 영향이 없어 scrollHeight로 원본 높이를 안정적으로 측정할 수 있다.
 *
 * ⚠ 스케일 기준은 반드시 top-left + translateX 센터링이어야 한다.
 * origin-top(가로 중앙)은 콘텐츠가 뷰포트보다 넓을 때(3840을 FHD에서 축소)
 * (baseWidth−baseWidth·s)/2 만큼 우측 시프트를 일으켜 우측이 잘린다(실측 재현).
 */
export default function FitScreen({ children, baseWidth = 1920 }: Props) {
  const contentRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [offsetX, setOffsetX] = useState(0);

  useEffect(() => {
    const update = () => {
      const naturalH = contentRef.current?.scrollHeight || (baseWidth * 9) / 16;
      const s = Math.min(
        window.innerWidth / baseWidth,
        window.innerHeight / naturalH,
      );
      const safe = s > 0 ? s : 1;
      setScale(safe);
      // 스케일 후 남는 가로 여백의 절반만큼 이동해 수평 중앙 정렬
      setOffsetX(Math.max(0, (window.innerWidth - baseWidth * safe) / 2));
    };
    update();
    window.addEventListener("resize", update);
    const ro = new ResizeObserver(update);
    if (contentRef.current) ro.observe(contentRef.current);
    return () => {
      window.removeEventListener("resize", update);
      ro.disconnect();
    };
  }, [baseWidth]);

  return (
    <div className="h-screen overflow-hidden bg-[#0b1526]">
      <div
        ref={contentRef}
        className="origin-top-left"
        style={{
          width: baseWidth,
          transform: `translateX(${offsetX}px) scale(${scale})`,
        }}
      >
        {children}
      </div>
    </div>
  );
}
