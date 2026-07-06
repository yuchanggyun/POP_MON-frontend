// app/(protected)/track/_components/ProcessTimeline.tsx
"use client";

import { useEffect, useRef, useState } from "react";
import type { ProcessNode } from "./types";
import ProcessCard from "./ProcessCard";

interface CardPosition {
  x: number;
  y: number;
  width: number;
  height: number;
}

export default function ProcessTimeline({ processes }: { processes: ProcessNode[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [cardPositions, setCardPositions] = useState<CardPosition[]>([]);

  useEffect(() => {
    if (!containerRef.current) return;

    const updatePositions = () => {
      const container = containerRef.current;
      if (!container) return;

      const cards = container.querySelectorAll('[data-process-card]');
      const containerRect = container.getBoundingClientRect();

      const positions: CardPosition[] = Array.from(cards).map((card) => {
        const rect = card.getBoundingClientRect();
        return {
          x: rect.left - containerRect.left + rect.width / 2,
          y: rect.top - containerRect.top + rect.height / 2,
          width: rect.width,
          height: rect.height,
        };
      });

      setCardPositions(positions);
    };

    updatePositions();
    window.addEventListener('resize', updatePositions);

    // 초기 렌더링 후 한번 더 업데이트 (폰트 로딩 등으로 인한 레이아웃 변경 대응)
    setTimeout(updatePositions, 100);

    return () => window.removeEventListener('resize', updatePositions);
  }, [processes]);

  // 연결선을 그리기 위한 함수
  const renderConnections = () => {
    if (cardPositions.length < 2) return null;

    const connections = [];

    for (let i = 0; i < cardPositions.length - 1; i++) {
      const current = cardPositions[i];
      const next = cardPositions[i + 1];

      const currentRow = Math.floor(i / 5);
      const nextRow = Math.floor((i + 1) / 5);

      // 같은 행 내에서 연결 (수평선)
      if (currentRow === nextRow) {
        connections.push(
          <line
            key={`line-${i}`}
            x1={current.x + current.width / 2}
            y1={current.y}
            x2={next.x - next.width / 2}
            y2={next.y}
            stroke="#94a3b8"
            strokeWidth="2"
            strokeDasharray="5,5"
            markerEnd="url(#arrowhead)"
          />
        );
      }
      // 다음 행으로 연결 (N자 형태)
      else {
        // current.x, current.y는 카드 중심 좌표
        const startX = current.x; // 현재 카드 중심
        const startY = current.y + current.height / 2; // 현재 카드 아래쪽 끝
        const endX = next.x; // 다음 카드 중심
        const endY = next.y - next.height / 2; // 다음 카드 위쪽 끝

        // N자 형태: 아래로 -> 왼쪽으로 -> 아래로
        const r = 12; // 모서리 둥글기

        // 수평선을 두 카드 사이 적절한 위치에 배치
        const midY = startY + (endY - startY) * 0.4; // 시작과 끝 사이의 40% 지점

        // N자 형태 구성:
        // 1. 현재 카드 아래쪽에서 시작
        // 2. 아래로 수직 이동
        // 3. 왼쪽(또는 오른쪽)으로 수평 이동
        // 4. 아래로 수직 이동 (화살표가 아래를 향하도록)
        // 5. 다음 카드 위쪽에 도착
        const path = [
          `M ${startX},${startY}`,
          `L ${startX},${midY - r}`,
          `Q ${startX},${midY} ${startX + (endX > startX ? r : -r)},${midY}`,
          `L ${endX + (endX > startX ? -r : r)},${midY}`,
          `Q ${endX},${midY} ${endX},${midY + r}`,
          `L ${endX},${endY}`
        ].join(' ');

        connections.push(
          <path
            key={`path-${i}`}
            d={path}
            fill="none"
            stroke="#94a3b8"
            strokeWidth="2"
            strokeDasharray="5,5"
            markerEnd="url(#arrowhead)"
          />
        );
      }
    }

    return connections;
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div ref={containerRef} className="relative">
        {/* 카드 그리드 */}
        <div className="grid grid-cols-5 gap-x-6 gap-y-8 relative">
          {processes.map((p) => (
            <div key={p.id} className="relative" data-process-card>
              <ProcessCard node={p} />
            </div>
          ))}
        </div>

        {/* SVG 연결선 레이어 */}
        {cardPositions.length > 0 && (
          <svg
            className="absolute top-0 left-0 w-full h-full pointer-events-none z-20"
            style={{ height: '100%' }}
          >
            <defs>
              <marker
                id="arrowhead"
                markerWidth="4"
                markerHeight="4"
                refX="3.5"
                refY="2"
                orient="auto"
              >
                <polygon points="0 0, 4 2, 0 4" fill="#94a3b8" />
              </marker>
            </defs>
            {renderConnections()}
          </svg>
        )}
      </div>

      <div className="mt-3 text-xs text-slate-500">
        * 점선 화살표는 공정 진행 순서를 나타냅니다
      </div>
    </div>
  );
}
