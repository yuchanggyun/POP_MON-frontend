import { RawDeptRow, RawErrorRow } from './proc-error.util';

export type ProcErrorFindParams = {
  /** 'YYYYMMDD' — SP StopDateStr (생략=전체) */
  from?: string;
  /** 'YYYYMMDD' — SP StopDateEnd (생략=전체) */
  to?: string;
};

export type FactUnitNameRow = { factUnit: number; factUnitName: string };

export abstract class ProcErrorRepository {
  /**
   * evdm_SPDPOPProcErrorListQuery EXEC (FactUnit=0 전체 고정 —
   * SP 필터는 조인실패 고아 행을 배제하므로 서버 TS 후처리로 필터한다)
   */
  abstract findErrorRows(params: ProcErrorFindParams): Promise<RawErrorRow[]>;

  /** EVDM_TPDPOPProcErrorResult ⋈ _TDADept 전량 (RelDeptQuery 동일 대상, 웹전용 1쿼리) */
  abstract findDeptRows(): Promise<RawDeptRow[]>;

  /** _TDAFactUnit 명칭 사전 */
  abstract findFactUnitNames(): Promise<FactUnitNameRow[]>;
}
