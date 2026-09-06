// app/(protected)/pop/work-entry/_lib/types.ts
// 백엔드 SP 결과 행 (원화면 PgmSeq 2003741 그리드 매핑)

/** SS1 작업장(구역) */
export interface ZoneRow {
  FactUnit: number;
  FactUnitName: string;
  ShopCode: number;
  Shop: string;
  ProcLocSeq: number;
  ProcLocName: string;
}

/** SS2 작업자 선택 (2단 배치) */
export interface WorkerPairRow {
  LeftDeptSeq: number | null;
  LeftEmpSeq: number | null;
  LeftEmpName: string | null;
  RightDeptSeq: number | null;
  RightEmpSeq: number | null;
  RightEmpName: string | null;
}

/** SS6 생산계획 */
export interface PlanRow {
  FactUnit: number;
  ProdPlanSeq: number;
  ProdPlanNo: string;
  ModelSeq: number;
  ModelName: string | null;
  SerialNo: string | null;
  PoPProcSeq: number;
  ProcLocSeq: number;
  ProcTypeSeq: number;
  TemplateSeq?: number | null;
  ItemSeq?: number | null;
  ItemNo?: string | null;
  ItemName?: string | null;
  PlannedQty: number | null;
  ActualQty: number | null;
  WorkStatusName: string | null;
  /** FactUnit=4(.206)에서는 미반환 */
  CompleteDate?: string | null;
  CompleteYN?: string | number | null;
  /**
   * 결함2 — /plans 요청에 line을 실었을 때만 백엔드가 채워준다(라인 전용 페이지 전용).
   * WorkStatusName='공정이상'인데 이 값이 0이면 실제로는 정상적인 '중단'이다
   * (evdm_SPDPOPDailyWorkModelSerialQuery가 중단을 공정이상으로 승격하는 버그 — 웹에서
   * 재판정, ../_line/lineTheme.ts resolvePlanStatus 참고). 통합 페이지 조회에는 없다.
   */
  HasProcError?: 0 | 1;
}

/** SS3 공정 목록 */
export interface ProcRow {
  FactUnit: number;
  ProdPlanSeq: number;
  ProdPlanNo: string;
  ModelSeq: number;
  ModelName: string | null;
  SerialNo: string | null;
  PoPProcSeq: number;
  ProcTypeProcNo: string | number | null;
  ProcTypeSeq: number;
  ProcTypeName: string | null;
  ProcSeq: number;
  ProcLocSeq: number;
  ProcName: string | null;
  WorkSeq: number | null;
  WorkStatus: number | null;
  WorkStatusName: string | null;
  ProcErrorYN: string | null;
  WorkingSTDate: string | null;
  WorkingENDDate: string | null;
  StartDate: string | null;
  TotalWorkingHour: string | null;
  PlannedQty: number | null;
  ActualQty: number | null;
  CompletedQty: number | null;
}

/** SS5 투입 작업자 */
export interface ProcWorkerRow {
  WorkSeq: number;
  WorkSerl: number;
  DeptSeq: number | null;
  EmpSeq: number;
  EmpSerl: number;
  EmpName: string | null;
  WorkingDate: string | null;
  WorkingHourFr: string | null;
  WorkingHourTo: string | null;
  ProcErrorState: string | null;
  ProcErrorYN: string | number | null;
  ActualQty: number | null;
}
