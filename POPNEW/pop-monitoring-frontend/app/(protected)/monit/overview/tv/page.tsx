// app/(protected)/monit/overview/tv/page.tsx
import { Suspense } from "react";
import OverviewTvClient from "./Client";

export const metadata = {
  title: "공정 모니터링 종합 TV | POP Monitoring",
};

export default function Page() {
  return (
    <Suspense>
      <OverviewTvClient />
    </Suspense>
  );
}
