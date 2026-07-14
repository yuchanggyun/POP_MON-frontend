// app/(protected)/pop/unit-progress/page.tsx
import { Suspense } from "react";
import UnitProgressClient from "./Client";

export const metadata = {
  title: "POP 호기별 작업 진도 현황 | POP Monitoring",
};

// useSearchParams(?apiBase 진단 오버라이드) 사용 — Suspense 경계 필수
export default function Page() {
  return (
    <Suspense fallback={null}>
      <UnitProgressClient />
    </Suspense>
  );
}
