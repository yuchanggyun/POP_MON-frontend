// app/(protected)/monit/hed/fe/page.tsx
import HedDashboardClient from "../HedDashboardClient";

export const metadata = { title: "HED 생산현황 종합 모니터링 – FE사업부" };

export default function Page() {
  return <HedDashboardClient bu="fe" />;
}
