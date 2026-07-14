// app/(protected)/monit/waiting/page.tsx
import MonitWaitingClient from "./Client";

export const metadata = { title: "공정별 작업대기 현황" };

export default function Page() {
  return <MonitWaitingClient />;
}
