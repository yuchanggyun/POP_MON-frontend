export type PopInRateQtyRowDbDto = {
  ModelSeq: number;
  SerialNo: string;
  ProcTypeName: string;
  NeedQty: number;
  DelvQty: number;
  DelvInQty: number;
  OutQty: number;
};

export type PopInRateDelayRowDbDto = {
  ModelSeq: number;
  ModelName: string | null;
  SerialNo: string;
  ProcTypeName: string;
  ItemSeq: number;
  ItemNo: string | null;
  ItemName: string | null;
  NeedQty: number;
  DelvQty: number;
  DelvInQty: number;
  OutQty: number | null;
  FlowSrt: string;
  FlowEnd: string;
  DelayDays: number | null;
};

export type PopInRateQtyResultDbDto = {
  /** RS1: 공정흐름 집계 (기존 quantities) */
  flows: PopInRateQtyRowDbDto[];
  /** RS2: 자재 단위 입고지연 (공정 계획시작 도래 & 입고<소요, fossil 컷 적용) */
  delays: PopInRateDelayRowDbDto[];
};

export abstract class PopInRateQtyRepository {
  /**
   * 공정흐름별 납품/입고/생산불출 수량 + 자재 입고지연 계산
   * (BizUnit 전체, 약 60~90초, 한 배치에서 결과셋 2개).
   * 배치 evdm_SPDBOMHB_ProcInRateBatch 의 셋기반 재현 + 불출 품목귀속 (READ-ONLY, temp 테이블만 사용).
   * @param asOf 'YYYYMMDD' 기준일 (null = 현재/최신).
   */
  abstract computeQuantities(
    factUnit: number,
    asOf?: string | null,
  ): Promise<PopInRateQtyResultDbDto>;
}
