// app/(protected)/pop/work-okqty/page.tsx
import WorkOkqtyClient from "./Client";

export const metadata = {
  title: "POP공수(양품수량) 조회 | POP Monitoring",
};

export default function Page() {
  return <WorkOkqtyClient />;
}
