// app/(protected)/monit/hed/workers/page.tsx
import WorkerStatusClient from "./Client";

export const metadata = { title: "HED 인원별 생산현황 조회" };

export default function Page() {
  return <WorkerStatusClient />;
}
