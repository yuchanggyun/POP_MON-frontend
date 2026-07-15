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
  /** 구매요청 수량 (BOMHub 추적 승계, 2026-07-15 회사 룰) */
  POReqQty: number | null;
  /** 발주 수량 — 미입고 판정의 전제 (발주분만 미입고로 관리) */
  POQty: number | null;
  /** 구매예정일자 = 공정계획시작일 − 리드타임(특장21/그외5 + 도장조정), evdm_SPDPBOMALLQuery 산출 */
  RequestDate: string | null;
  /** 구매요청 마감(RequestDate) 경과일 — 미입고 예상 판정/정렬용. 미도래면 0 이하 */
  ReqOverdueDays: number | null;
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
