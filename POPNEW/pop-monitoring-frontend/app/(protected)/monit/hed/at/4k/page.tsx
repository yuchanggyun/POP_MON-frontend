// app/(protected)/monit/hed/at/4k/page.tsx
import HedAt4kDashboardClient from "../../HedAt4kDashboardClient";

export const metadata = {
  title: "HED 생산현황 종합 모니터링 – AT사업부 (4K)",
};

export default function Page() {
  return <HedAt4kDashboardClient />;
}
