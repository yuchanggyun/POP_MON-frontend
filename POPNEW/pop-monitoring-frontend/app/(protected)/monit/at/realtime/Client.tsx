// app/(protected)/monit/at/realtime/Client.tsx
"use client";

import AtMonitView from "../_components/AtMonitView";

/** /monit/at/realtime — 실시간 뷰: live-status(현재 작업중)만, 시작시간 강조 */
export default function AtRealtimeClient() {
  return <AtMonitView mode="live" />;
}
