// app/(protected)/monit/hed/wip/at/page.tsx
import BuWipClient from "../BuWipClient";

export const metadata = { title: "AT 공정별 재공품 현황" };

export default function Page() {
  return <BuWipClient bu="at" />;
}
