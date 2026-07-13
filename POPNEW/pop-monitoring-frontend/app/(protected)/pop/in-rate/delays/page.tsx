// app/(protected)/pop/in-rate/delays/page.tsx
import { Suspense } from "react";
import DelaysClient from "./Client";

export const metadata = { title: "자재 입고 지연현황 | POP" };

// useSearchParams(?apiBase 진단 오버라이드) 사용 — Suspense 경계 필수
export default function Page() {
  return (
    <Suspense fallback={null}>
      <DelaysClient />
    </Suspense>
  );
}
