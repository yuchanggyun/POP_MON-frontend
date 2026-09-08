// app/(protected)/monit/cp/_lib/utils.ts
//
// CP 전용 유틸. 사업부 무관 함수(isProcData·isLineId·calculateStatsForKeys·formatTime)는
// monit/_shared/_lib/utils.ts 로 옮겼다 (2026-09-08, DR 모니터링 추가).

import type { ProcRow, GridStats } from "../../_shared/_lib/types";
import { calculateStatsForKeys } from "../../_shared/_lib/utils";
import { PROCESS_DEFS } from "./constants";

const PROCESS_KEYS = PROCESS_DEFS.map((proc) => proc.key);

/** CP 공정 7종 고정 집계. 공정 키를 지정하려면 _shared 의 calculateStatsForKeys 를 쓴다. */
export const calculateStats = (rows: ProcRow[]): GridStats =>
  calculateStatsForKeys(rows, PROCESS_KEYS);
