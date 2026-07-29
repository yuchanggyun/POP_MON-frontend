// app/(protected)/pop/mm-out-req-item-status/page.tsx
import MmOutReqItemStatusClient from "./Client";

export const metadata = {
  title: "자재출고요청품목현황 | POP Monitoring",
};

export default function Page() {
  return <MmOutReqItemStatusClient />;
}
