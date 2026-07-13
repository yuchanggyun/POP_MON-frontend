// app/(protected)/pop/speed/page.tsx
import { Suspense } from "react";
import SpeedClient from "./Client";

export const metadata = {
  title: "POP 생산속도 분석 | POP Monitoring",
};

export default function Page() {
  return (
    <Suspense>
      <SpeedClient />
    </Suspense>
  );
}
