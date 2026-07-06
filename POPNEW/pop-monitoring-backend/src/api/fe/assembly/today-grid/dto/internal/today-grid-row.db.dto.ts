type ProcIndex =
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6
  | 7
  | 8
  | 9
  | 10
  | 11
  | 12
  | 13
  | 14
  | 15
  | 16
  | 17
  | 18
  | 19;

type ProcKey = `PROC_${ProcIndex}`;

/**
 * evdm_TPDPOPDailyWorkProcDailyWorkingQuery (factUnit=3) raw row.
 * 실측 기준 PROC_1~PROC_16 반환 (PROC_15=행번호, PROC_16=NULL).
 */
export type FeTodayGridRowDbDto = Partial<Record<ProcKey, string | null>>;
