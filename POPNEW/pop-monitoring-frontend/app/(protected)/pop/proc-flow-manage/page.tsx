// app/(protected)/pop/proc-flow-manage/page.tsx
import ProcFlowManageClient from "./Client";

export const metadata = {
  title: "POP 공정흐름진행관리 | POP Monitoring",
};

export default function Page() {
  return <ProcFlowManageClient />;
}
