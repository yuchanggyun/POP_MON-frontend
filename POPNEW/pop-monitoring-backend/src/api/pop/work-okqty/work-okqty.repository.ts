import { WorkOkqtyQueryDto } from './dto/request';

/**
 * evdm_TPDPOPDailyWorkOKQtyQuery 결과셋 → camelCase 매핑 (브리프 C표 기준).
 *
 * 그리드 표시 대상 59컬럼만 선언한다 — C표에서 "(§6b 없음)"으로 분류된
 * 내부/미정의 6컬럼(TemplatProcNo/WorkTimeGroup/IDX_NO/FactUnitOld/DeptSeqOld/
 * WorkDateOld)은 §6b(ControlSeq1269 그리드 컬럼정의)에 캡션 자체가 없어 제외했다.
 * §6b에는 있으나 SP가 채우지 않는 5개(OKQty/ProdQty/StdUnitProdQty/StdUnitOKQty/
 * FromSTDQty)도 조회 결과가 아닌 사용자 입력 셀로 추정되어 제외(브리프 §H.3, 저장
 * 스코프 — 이 화면은 조회 전용 재현).
 *
 * 날짜/시각류(workingDate, workDate, workStartTime, workEndTime)는 문자열 그대로.
 */
export interface WorkOkqtyRow {
  prodPlanNo: string;
  workOrderNo: string;
  workOrderSeq: number;
  workOrderSerl: number;
  workingDate: string;
  modelName: string;
  serialNo: string;
  procTypeName: string;
  toTalWorkTime: string;
  allToTalWorkTime: string;
  monthlyOKQty: number | null;
  allOKQty: number | null;
  procHour: number | null;
  workCenterSeq: number;
  goodItemSeq: number;
  procRev: string;
  itemBomRevName: string;
  procSeq: number;
  pjtSeq: number;
  wbsSeq: number;
  assyItemSeq: number;
  prodUnitSeq: number;
  orderQty: number;
  progressQty: number;
  workStartTime: string;
  workEndTime: string;
  workHour: number;
  empSeq: number;
  workerQty: number;
  realLotNo: string;
  workType: number;
  remark: string;
  chainGoodsSeq: number;
  isProcQC: number;
  isLastProc: number;
  isPjt: number;
  factUnit: number;
  deptSeq: number;
  custSeq: number;
  workDate: string;
  badQty: number;
  stdUnitBadQty: number;
  serialNoFrom: string;
  workCondition1: string;
  workCondition2: string;
  workCondition3: string;
  workCondition4: number;
  workCondition5: number;
  workCondition6: number;
  subEtcInSeq: number;
  fromSeq: number;
  fromSerl: number;
  fromQty: number;
  fromTableSeq: number;
  toTableSeq: number;
  fromPgmSeq: number;
  toPgmSeq: number;
  prevFromTableSeq: number;
  flag: string;
}

export interface WorkOkqtyFactUnitRow {
  factUnit: number;
  factUnitName: string;
}

export abstract class WorkOkqtyRepository {
  abstract fetchRows(query: WorkOkqtyQueryDto): Promise<WorkOkqtyRow[]>;
  abstract fetchFactUnits(): Promise<WorkOkqtyFactUnitRow[]>;
}
