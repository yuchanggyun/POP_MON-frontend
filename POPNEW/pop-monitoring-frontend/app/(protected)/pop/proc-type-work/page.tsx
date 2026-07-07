// app/(protected)/pop/proc-type-work/page.tsx
import ProcTypeWorkClient from "./Client";

export const metadata = {
  title: "POP 공정흐름별 공수집계 | POP Monitoring",
};

export default function Page() {
  return <ProcTypeWorkClient />;
}
