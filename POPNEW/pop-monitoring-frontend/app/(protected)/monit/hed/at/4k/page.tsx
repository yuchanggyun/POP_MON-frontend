// app/(protected)/monit/hed/at/4k/page.tsx — 4K(3840×2160) 네이티브 사이니지
import HedAt4kDashboardClient from "../../HedAt4kDashboardClient";

export const metadata = {
  title: "HED 생산현황 종합 모니터링 – AT사업부 (4K)",
};

export default function Page() {
  return <HedAt4kDashboardClient />;
}
