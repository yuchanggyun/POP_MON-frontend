// app/(protected)/monit/hed/wip/fe/page.tsx
import BuWipClient from "../BuWipClient";

export const metadata = { title: "FE 공정별 재공품 현황" };

export default function Page() {
  return <BuWipClient bu="fe" />;
}
