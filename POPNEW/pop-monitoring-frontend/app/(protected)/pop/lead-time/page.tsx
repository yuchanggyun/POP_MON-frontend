// app/(protected)/pop/lead-time/page.tsx
import { Suspense } from "react";
import LeadTimeClient from "./Client";

export default function Page() {
  return (
    <Suspense>
      <LeadTimeClient />
    </Suspense>
  );
}
