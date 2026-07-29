import { MmOutReqItemStatusQueryDto } from './dto/request';
import { MmOutReqItemStatusRow } from './mm-out-req-item-status.util';

export interface FactUnitRow {
  factUnit: number;
  factUnitName: string;
}

export interface MmOutReqItemStatusFetchResult {
  rows: MmOutReqItemStatusRow[];
  elapsedMs: number;
}

/** 사전 COUNT 결과 */
export interface MmOutReqItemStatusCountResult {
  /**
   * SP **적재** 행수 (실측 5/5 전체조인판과 정확히 일치).
   * ★ 화면에 나오는 **출력** 행수는 이보다 적다 — 출력층에서 더 걸러지기 때문이다.
   *   (실측: FU=4 2026-07 → 적재 2,452 / 출력 893)
   *   비용은 적재층에 있으므로 게이트는 적재 행수로 판정하는 것이 맞다.
   */
  rows: number;
  elapsedMs: number;
}

export abstract class MmOutReqItemStatusRepository {
  abstract fetchRows(
    query: MmOutReqItemStatusQueryDto,
  ): Promise<MmOutReqItemStatusFetchResult>;

  /**
   * ★ 사전 COUNT — SP 를 돌리기 **전에** 행수를 센다.
   * 실측 112~129ms. 106초짜리 조회를 0.13초로 막는다.
   */
  abstract countRows(
    query: MmOutReqItemStatusQueryDto,
  ): Promise<MmOutReqItemStatusCountResult>;
  abstract fetchFactUnits(): Promise<FactUnitRow[]>;
}
