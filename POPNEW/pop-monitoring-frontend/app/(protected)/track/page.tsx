// app/(protected)/track/page.tsx
import TrackPageClient from "./_components/TrackPageClient";

export default function Page() {
  // ✅ API 통신은 제외: Client에서 mock data 사용
  return <TrackPageClient />;
}
