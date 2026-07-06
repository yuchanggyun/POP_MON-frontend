/**
 * 제관 일일 실적 raw row (2026-07-06 실DB 검증 쿼리 기준).
 * EVDM_TPDPOPDailyWork × DailyWorker × BaseProcess × DailyProdPlan(OUTER APPLY)
 * × _TDAUMinor(모델명) × _TDAEMP(작업자명) — 작업자 1명당 1행.
 */
export type FeFabricationDailyWorkRowDbDto = {
  ProcName: string;
  ModelName: string;
  SerialNo: string;
  WorkSeq: number;
  WorkStatus: number;
  EmpSeq: number;
  EmpName: string;
  TotalMinutes: number;
};
