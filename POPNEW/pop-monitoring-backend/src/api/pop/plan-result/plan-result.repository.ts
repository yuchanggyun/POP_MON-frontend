import { PlanResultAuxRowsQueryDto, PlanResultRowsQueryDto } from './dto/request';

/** 브리프 C-1표: 본조회 evdm_SPDPOPProcPlanResultQuery → SSNew 결과그리드 (25컬럼) */
export interface PlanResultRow {
  prodPlanSeq: number;
  prodPlanNo: string;
  poPProcSeq: number;
  modelName: string;
  serialNo: string;
  itemNo: string;
  itemName: string;
  templateSeq: number;
  templateName: string;
  templatProcNo: number;
  templatToProcNo: number;
  procTypeSeq: number;
  procTypeName: string;
  procTypeProcNo: number;
  procTypeToProcNo: number;
  procSeq: number;
  procName: string;
  stdWorkTime: number;
  srtDate: string;
  srtTime: string;
  endDate: string;
  endTime: string;
  remark: string;
  /** LEFT OUTER — NULL 가능(probe-1 1행 실측 NULL) */
  procLocSeq: number | null;
  procLocName: string | null;
}

/** 브리프 C-2표: 보조조회 evdm_SPDPOPProcPlanQuery → GridCanvasC16 (캡션 미확보, 실렌더 여부 Task 7 판정 대기) */
export interface PlanResultAuxRow {
  /** POP 미연결 시 NULL(probe-master-1 실측) */
  poPProcSeq: number | null;
  prodPlanSeq: number;
  prodPlanNo: string;
  factUnit: number;
  factUnitName: string;
  itemSeq: number;
  itemNo: string;
  itemName: string;
  prodQty: number;
  /** _TPDMPSDailyProdPlan 원본 기간 (POP 계획기간과 다를 수 있음) */
  srtDate: string;
  endDate: string;
  itemClassSeq: number;
  itemClassMName: string;
  modelSeq: number;
  modelName: string;
  /** FORMAT(MF.ModelFrom,'0000') 가공값 */
  serialNo: string;
  /** POP 미연결 행은 NULL(probe-master-1 실측) */
  templateSeq: number | null;
  templateName: string | null;
  /** ISNULL(POP.SrtDate, SP.SrtDate) */
  procSrtDate: string;
  /** POP 그룹 MAX(ShipDate) */
  shipDate: string | null;
}

export interface PlanResultFactUnitRow {
  factUnit: number;
  factUnitName: string;
}

export abstract class PlanResultRepository {
  abstract fetchFactUnits(): Promise<PlanResultFactUnitRow[]>;
  abstract fetchRows(query: PlanResultRowsQueryDto): Promise<PlanResultRow[]>;
  abstract fetchAuxRows(query: PlanResultAuxRowsQueryDto): Promise<PlanResultAuxRow[]>;
}
