// app/(protected)/monit/hed/cp/4k/page.tsx — 4K(3840×2160) 네이티브 사이니지
import Hed4kDashboardClient from "../../Hed4kDashboardClient";

export const metadata = { title: "HED 생산현황 종합 모니터링 – CP사업부 (4K)" };

export default function Page() {
  return <Hed4kDashboardClient bu="cp" />;
}
