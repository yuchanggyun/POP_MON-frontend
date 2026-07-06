// app/(protected)/monit/at/Client.tsx
"use client";

import AtMonitView from "./_components/AtMonitView";

/** /monit/at — 금일 뷰: today-grid 행 전부 (작업 종료건 포함) */
export default function AtMonitClient() {
  return <AtMonitView mode="today" />;
}
