// app/(protected)/monit/fe/jegwan/_lib/jegwanApi.ts

import { z } from "zod";
import type { JegwanDaily } from "./types";

/** 백엔드 ResponseInterceptor 표준 응답 {success, data, meta} 경계 검증 */
const workerSchema = z.object({
  empSeq: z.number(),
  name: z.string(),
  hours: z.number(),
});

const cardSchema = z.object({
  workSeq: z.number(),
  zone: z.string(),
  dan: z.string(),
  procName: z.string(),
  modelName: z.string(),
  serialNo: z.string(),
  workStatus: z.number(),
  statusLabel: z.string(),
  workerCount: z.number(),
  totalHours: z.number(),
  workers: z.array(workerSchema),
});

const dailySchema = z.object({
  date: z.string(),
  requestedDate: z.string(),
  autoFallback: z.boolean(),
  cards: z.array(cardSchema),
  summary: z.object({
    activeZones: z.number(),
    units: z.number(),
    workers: z.number(),
    totalHours: z.number(),
  }),
});

const responseSchema = z.object({
  success: z.boolean(),
  data: dailySchema.nullable(),
});

export const fetchJegwanDaily = async (
  date: string | null,
  apiBaseOverride: string | null,
): Promise<JegwanDaily> => {
  // apiBaseOverride: ?apiBase= 진단용 (백엔드 포트 확정 전 임시 검증 경로)
  const apiUrl = apiBaseOverride || process.env.NEXT_PUBLIC_API_URL || "";
  const qs = date ? `?date=${date}` : "";
  const response = await fetch(
    `${apiUrl}/api/fe/fabrication/daily-work${qs}`,
    { cache: "no-store" },
  );

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const payload: unknown = await response.json();
  const parsed = responseSchema.parse(payload);

  if (!parsed.success || !parsed.data) {
    throw new Error("API returned success=false");
  }

  return parsed.data;
};
