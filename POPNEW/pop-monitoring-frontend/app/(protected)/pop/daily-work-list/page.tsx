// app/(protected)/pop/daily-work-list/page.tsx
import DailyWorkListClient from "./Client";

export const metadata = {
  title: "POP 공정일정조회 | POP Monitoring",
};

export default function Page() {
  return <DailyWorkListClient />;
}
