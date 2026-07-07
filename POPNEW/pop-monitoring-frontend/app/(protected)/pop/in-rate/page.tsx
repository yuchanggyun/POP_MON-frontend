// app/(protected)/pop/in-rate/page.tsx
import PopInRateClient from "./Client";

export const metadata = {
  title: "POP 소요자재 입고정보 조회 | POP Monitoring",
};

export default function Page() {
  return <PopInRateClient />;
}
