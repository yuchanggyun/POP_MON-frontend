// app/(protected)/pop/std-worktime/page.tsx
import StdWorktimeClient from "./Client";

export const metadata = {
  title: "POP 기종호기별 작업공수 | POP Monitoring",
};

export default function Page() {
  return <StdWorktimeClient />;
}
