// app/(protected)/monit/hed/wip/cp/page.tsx
import BuWipClient from "../BuWipClient";

export const metadata = { title: "CP 공정별 재공품 현황" };

export default function Page() {
  return <BuWipClient bu="cp" />;
}
