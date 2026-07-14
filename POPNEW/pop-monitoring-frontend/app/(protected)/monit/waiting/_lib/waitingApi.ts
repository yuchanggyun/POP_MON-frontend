// app/(protected)/monit/waiting/_lib/waitingApi.ts
import { waitingResponseSchema, type WaitingData } from "./types";

/** 백엔드 API 베이스 URL (미설정 시 동일 오리진) — 대기/fossil fetch 공용 */
export const apiBase = (): string => process.env.NEXT_PUBLIC_API_URL || "";

export const fetchWaiting = async (factUnit: number): Promise<WaitingData> => {
  const response = await fetch(
    `${apiBase()}/api/monitor/waiting?factUnit=${factUnit}`,
    { cache: "no-store" },
  );
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload: unknown = await response.json();
  const parsed = waitingResponseSchema.parse(payload);
  if (!parsed.success || !parsed.data) {
    throw new Error("API returned success=false");
  }
  return parsed.data;
};
