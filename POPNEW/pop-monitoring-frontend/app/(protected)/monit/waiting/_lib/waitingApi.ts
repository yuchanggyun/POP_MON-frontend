// app/(protected)/monit/waiting/_lib/waitingApi.ts
import { waitingResponseSchema, type WaitingData } from "./types";

export const fetchWaiting = async (factUnit: number): Promise<WaitingData> => {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "";
  const response = await fetch(
    `${apiUrl}/api/monitor/waiting?factUnit=${factUnit}`,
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
