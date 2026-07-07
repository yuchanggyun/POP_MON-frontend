// app/(protected)/pop/proc-flow-status/page.tsx
import ProcFlowStatusClient from "./Client";

export const metadata = {
  title: "POP 공정흐름별 완료확인 | POP Monitoring",
};

export default function Page() {
  return <ProcFlowStatusClient />;
}
