// app/(protected)/pop/virt-work-entry/_lib/types.ts
// 백엔드 /api/at/pop-virt-work-entry/* 응답 행 (Task 7 브리프 §Step1 확정 타입)

export interface VirtOrderRow {
  VirtOrderSeq: number; VirtOrderNo: string; FactUnit: number;
  ModelSeq: number; ModelName: string; SerialNo: string | null;
  TemplateSeq: number; PlannedQty: number | null;
  SrtDate: string | null; EndDate: string | null;
  Status: number; Remark: string | null;
  WorkCnt: number; LastWorkDate: string | null;
  MappedProdPlanSeq: number | null; MappedDateTime: string | null;
}
export interface VirtProcRow {
  VirtProcSerl: number; TemplatProcNo: string; ProcTypeSeq: number;
  ProcTypeProcNo: string; ProcSeq: number; ProcName: string; ProcLocSeq: number;
  VirtWorkSeq: number | null; WorkStatus: number | null;
  WorkingSTDate: string | null; WorkingSTTime: string | null;
  WorkingENDDate: string | null; WorkingENDTime: string | null;
  EndYN: string | null; ToTWorkerCNT: number | null; ActualQty: number | null;
}
export interface VirtWorkerRow {
  WorkSerl: number; EmpSeq: number; EmpSerl: number; EmpName: string;
  DeptSeq: number | null; WorkingDate: string | null;
  WorkingHourFr: string | null; WorkingHourTo: string | null;
  TotalWorkingHour: string | null; WorkStatus: number | null;
  ActualQty: number | null; ProcErrorYN: string | null;
}
export interface MapCandidateRow {
  PoPProcSeq: number; ProdPlanSeq: number; ProdPlanNo: string;
  ItemNo: string; ItemName: string; ProdQty: number;
  SrtDate: string; EndDate: string; ModelName: string; SerialNo: string;
  FullMatch: number; MissingProcs: { ProcTypeSeq: number; ProcSeq: number }[];
}

/**
 * 작업자 선택(2단 배치) — 기존 /api/at/pop-work-entry/workers 응답 형태를 그대로 미러.
 * (Task 7 브리프 Interfaces: "작업자 선택 다이얼로그는 기존 workers API 재사용" — 그 응답 타입은
 * 브리프 §Step1에 명시되지 않아 work-entry/_lib/types.ts의 WorkerPairRow와 동일하게 정의한다.)
 */
export interface WorkerPairRow {
  LeftDeptSeq: number | null;
  LeftEmpSeq: number | null;
  LeftEmpName: string | null;
  RightDeptSeq: number | null;
  RightEmpSeq: number | null;
  RightEmpName: string | null;
}

/** 사업부 콤보 — 기존 /api/at/pop-work-entry/fact-units 응답 형태 미러 */
export interface FactUnitRow {
  FactUnit: number;
  FactUnitName: string;
}
