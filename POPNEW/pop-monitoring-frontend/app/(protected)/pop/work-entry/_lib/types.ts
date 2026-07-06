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
