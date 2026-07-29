import { MmOutReqItemQueryDto } from './dto/request';
import {
  DeptRow,
  EmpRow,
  MmOutReqItemRow,
  WarehouseRow,
} from './mm-out-req-item.util';

export interface FactUnitRow {
  factUnit: number;
  factUnitName: string;
}

/** SP 1회 실행 결과 (페이징 전 전량 + 실행시간) */
export interface MmOutReqItemFetchResult {
  rows: MmOutReqItemRow[];
  elapsedMs: number;
}

/** 사전 COUNT 결과 */
export interface MmOutReqItemCountResult {
  /**
   * SP **적재** 행수 (실측 7건 중 6건 전체조인판과 정확히 일치, 1건은 과대=안전).
   * 조인이 필요한 조건(자재명 등)을 COUNT에서 뺐으므로 항상 **실제 이상**이다 —
   * 게이트가 뚫리는 방향(과소)으로는 틀리지 않는다.
   */
  rows: number;
  elapsedMs: number;
}

export abstract class MmOutReqItemRepository {
  abstract fetchRows(
    query: MmOutReqItemQueryDto,
  ): Promise<MmOutReqItemFetchResult>;

  /**
   * ★ 사전 COUNT — SP 를 돌리기 **전에** 행수를 센다.
   *
   * 고정 상한표가 원리적으로 실패한 자리를 대신한다(밀도가 213배 흔들려 어떤 상수도
   * 다른 구간에서 빗나갔다). 행수를 미리 알면 실행시간도 미리 안다.
   * 실측 평균 88ms — 84초를 막는 데 0.27초(최악)를 쓴다.
   */
  abstract countRows(
    query: MmOutReqItemQueryDto,
  ): Promise<MmOutReqItemCountResult>;

  /**
   * ★ 스캔폭 W — **필터 전 중간행수**.
   *
   * 적재 행수(L)만으로는 작업일 축 비용을 설명하지 못한다.
   * 실측: 적재 0행인데 SP 11.6초 — `WO.WorkDate` 술어가 조인 뒤로 밀려
   * 181만 행을 훑기 때문이다. 그 폭을 직접 센다.
   * 실측 비용 6~144ms.
   */
  abstract countScanWidth(
    query: MmOutReqItemQueryDto,
  ): Promise<MmOutReqItemCountResult>;

  /* --- 조회조건 코드헬프 (전부 조회 전용) --- */
  abstract fetchFactUnits(): Promise<FactUnitRow[]>;
  abstract fetchDepts(): Promise<DeptRow[]>;
  /** 사원은 2,936건이라 키워드 검색형 */
  abstract fetchEmps(keyword: string): Promise<EmpRow[]>;
  abstract fetchWarehouses(): Promise<WarehouseRow[]>;
}
