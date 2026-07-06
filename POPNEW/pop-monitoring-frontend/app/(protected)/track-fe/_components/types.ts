// app/(protected)/track-fe/_components/types.ts
import type { LotDetail } from "@/app/(protected)/track/_components/types";

export type LotDetailFE = LotDetail & {
  totalHoursText: string; // 예: "1185.0h"
};
