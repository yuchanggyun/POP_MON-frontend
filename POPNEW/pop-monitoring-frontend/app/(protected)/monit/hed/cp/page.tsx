// app/(protected)/monit/hed/cp/page.tsx
import HedDashboardClient from "../HedDashboardClient";

export const metadata = { title: "HED 생산현황 종합 모니터링 – CP사업부" };

export default function Page() {
  return <HedDashboardClient bu="cp" />;
}
