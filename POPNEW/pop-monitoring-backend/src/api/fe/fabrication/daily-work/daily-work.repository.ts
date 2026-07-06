import { FeFabricationDailyWorkRowDbDto } from './dto/internal/daily-work-row.db.dto';

export abstract class FabricationDailyWorkRepository {
  /** 해당 일자(YYYYMMDD)의 제관 작업자별 실적 raw rows */
  abstract findDailyRows(
    workingDate: string,
  ): Promise<FeFabricationDailyWorkRowDbDto[]>;

  /** workingDate 이하에서 제관 실적이 존재하는 가장 최근 일자 (없으면 null) */
  abstract findLatestWorkingDate(workingDate: string): Promise<string | null>;
}
