// app/(protected)/pop/proc-error/page.tsx
import ProcErrorClient from "./Client";

export const metadata = {
  title: "POP 공정이상 대시보드 | POP Monitoring",
};

export default function Page() {
  return <ProcErrorClient />;
}
