export type PopInRateQtyRowDbDto = {
  ModelSeq: number;
  SerialNo: string;
  ProcTypeName: string;
  NeedQty: number;
  DelvQty: number;
  DelvInQty: number;
  OutQty: number;
};

export abstract class PopInRateQtyRepository {
  /**
   * 공정흐름별 납품/입고/생산불출 수량 계산 (BizUnit 전체, 약 60~90초).
   * 배치 evdm_SPDBOMHB_ProcInRateBatch 의 셋기반 재현 + 불출 품목귀속 (READ-ONLY, temp 테이블만 사용).
   * @param asOf 'YYYYMMDD' 기준일 (null = 현재/최신).
   */
  abstract computeQuantities(
    factUnit: number,
    asOf?: string | null,
  ): Promise<PopInRateQtyRowDbDto[]>;
}
