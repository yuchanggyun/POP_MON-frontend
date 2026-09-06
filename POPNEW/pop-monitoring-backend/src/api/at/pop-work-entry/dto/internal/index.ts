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
  /**
   * 결함2 — evdm_SPDPOPDailyWorkModelSerialQuery의 종합 상태 계산이 '중단'을 '공정이상'으로
   * 승격한다(SP 본문 169~170행 실측). 실제 ProcErrorYN=1 존재 여부를
   * PopWorkEntryProcRepository.fetchPlans가 별도 집계해 덧붙인다. 처음엔 line 지정 조회
   * (라인 전용 페이지)에만 부여했으나, 2026-09-06부터 line 지정 여부와 무관하게 계획이
   * 1건 이상이면 항상 부여한다(통합/발주 페이지 포함) — optional(`?`)로 남긴 것은 SP가
   * 0건을 반환하는 경우 이 집계 자체를 생략하기 때문이다.
   */
  HasProcError?: 0 | 1;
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
