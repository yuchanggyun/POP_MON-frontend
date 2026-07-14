// app/(protected)/monit/overview/page.tsx
import { Suspense } from "react";
import OverviewClient from "./Client";

export const metadata = {
  title: "공정 모니터링 종합 현황 | POP Monitoring",
};

export default function Page() {
  return (
    <Suspense>
      <OverviewClient />
    </Suspense>
  );
}
