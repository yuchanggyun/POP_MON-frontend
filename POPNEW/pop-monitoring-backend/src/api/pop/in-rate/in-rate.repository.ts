import {
  PopInRateFiltersDbDto,
  PopInRateRowDbDto,
} from './dto/internal/in-rate-row.db.dto';

export type PopInRateFindParams = {
  factUnit: number;
  specSeq: number;
  modelSeq: number;
  serialNo: string;
};

export abstract class PopInRateRepository {
  /** evdm_SPDPOPInRateQuery 와 동일 조건의 raw rows (물리 순서 유지) */
  abstract findRows(params: PopInRateFindParams): Promise<PopInRateRowDbDto[]>;

  /** 조회조건 콤보 원천 (생산사업장 전체 + 데이터에 존재하는 사양구조/기종) */
  abstract findFilters(): Promise<PopInRateFiltersDbDto>;
}
