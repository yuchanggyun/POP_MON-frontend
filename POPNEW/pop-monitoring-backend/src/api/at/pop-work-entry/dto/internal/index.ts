import { PopLookupItem } from '../../pop-proc-flow.util';

/** evdm_SPDPOPDailyWorkProcLocAllQuery / Init set#1 행 */
export interface PopWorkEntryZoneRow {
  FactUnit: number;
  FactUnitName: string;
  ShopCode: number;
  Shop: string;
  ProcLocSeq: number;
  ProcLocName: string;
}

/** evdm_SPDPOPDailyWorkInit set#2 행 (작업자 2단 배치) */
export interface PopWorkEntryWorkerPairRow {
  LeftDeptSeq: number | null;
  LeftEmpSeq: number | null;
  LeftEmpName: string | null;
  RightDeptSeq: number | null;
  RightEmpSeq: number | null;
  RightEmpName: string | null;
}

/** evdm_SPDPOPDailyWorkModelSerialQuery 행 (SS6 생산계획) */
export interface PopWorkEntryPlanRow {
  FactUnit: number;
  ProdPlanSeq: number;
  ProdPlanNo: string;
  ModelSeq: number;
  ModelName: string | null;
  SerialNo: string | null;
  PoPProcSeq: number;
  ProcLocSeq: number;
  ProcTypeSeq: number;
  TemplateSeq: number | null;
  ItemSeq: number | null;
  ItemNo: string | null;
  ItemName: string | null;
  PlannedQty: number | null;
  ActualQty: number | null;
  WorkStatusName: string | null;
  CompleteDate: string | null;
  CompleteYN: string | number | null;
}

/** evdm_SPDPOPDailyWorkProcQuery_AT 행 (SS3 공정 목록) */
export interface PopWorkEntryProcRow {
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

/** evdm_SPDPOPDailyWorkPBOMQuery 행 (부품목록 팝업) */
export interface PopPbomRow {
  Color: number;
  SpecDetailNameK: string | null;
  TopItemNo: string | null;
  AssyItemNo: string | null;
  ItemNo: string | null;
  ItemName: string | null;
  Qty: number | null;
  BomQty: number | null;
  OrderQty: number | null;
  Spec: string | null;
  Material: string | null;
}

/** evdm_TPDPOPDailyWorkProcTypeWorkEndQuery 3결과셋 (공정진행현황 팝업) */
export interface PopProcTypeStatusResult {
  columns: { ColIDX: number; Title: string | null }[];
  rows: {
    RowIDX: number;
    ProdPlanSeq: number | null;
    ModelSeq: number | null;
    SerialNo: string | null;
    ModelName: string | null;
    ProdPlanNo: string | null;
    TotWorkTime: string | null;
  }[];
  cells: { RowIDX: number; ColIDX: number; StatusValue: string | null }[];
}

/** GET /proc-flow-lookups 응답 (사양구조=_TDAUMinor 2002, 기종=2001) */
export interface PopProcFlowLookupsResult {
  specs: PopLookupItem[];
  models: PopLookupItem[];
}

/** evdm_SPDPOPDailyWorkerQry 행 (SS5 투입 작업자) */
export interface PopWorkEntryProcWorkerRow {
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
