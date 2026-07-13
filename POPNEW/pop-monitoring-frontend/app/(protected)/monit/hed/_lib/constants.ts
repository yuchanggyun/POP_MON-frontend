// app/(protected)/monit/hed/_lib/constants.ts
import type { BuKey } from "./types";

export const REFRESH_MS = 300_000; // 5분 (KPI 성격 — 명세 §9.4)

export const BU_CONFIG: Record<BuKey, { label: string; factUnit: number }> = {
  fe: { label: "FE사업부", factUnit: 3 },
  cp: { label: "CP사업부", factUnit: 2 },
};
