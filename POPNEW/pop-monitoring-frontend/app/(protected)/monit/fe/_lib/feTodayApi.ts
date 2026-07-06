// app/(protected)/monit/fe/_lib/feTodayApi.ts

import { z } from "zod";
import type { FeTodayRow } from "./types";
import { FACT_UNIT } from "./constants";

/** 백엔드 ResponseInterceptor 표준 응답 {success, data, meta} 경계 검증 */
const feTodayRowSchema = z.record(
  z.string(),
  z.union([z.string(), z.number(), z.null()]),
);

const feTodayGridResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(feTodayRowSchema).nullable(),
});

export const fetchFeTodayGrid = async (): Promise<FeTodayRow[]> => {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "";
  const response = await fetch(
    `${apiUrl}/api/fe/assembly/today-grid?factUnit=${FACT_UNIT}`,
    { cache: "no-store" },
  );

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const payload: unknown = await response.json();
  const parsed = feTodayGridResponseSchema.parse(payload);

  if (!parsed.success) {
    throw new Error("API returned success=false");
  }

  return parsed.data ?? [];
};
