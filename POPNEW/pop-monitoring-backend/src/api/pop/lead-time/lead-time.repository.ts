import { LeadTimeUnitDbRow } from './lead-time.analysis.util';

export abstract class LeadTimeRepository {
  /**
   * 완성 호기 단위 리드타임 행 (완성일 fromYmd 이후, READ-ONLY).
   * 완성 = ChkInfo CompleteYN='1' MAX(CompleteDate), 시작 = MIN(WorkingSTDate).
   * 음수 리드타임(데이터 결함)은 SQL에서 제외하고 개수만 별도 반환.
   */
  abstract findCompletedUnits(
    factUnit: number,
    fromYmd: string,
  ): Promise<{ rows: LeadTimeUnitDbRow[]; excludedNegative: number }>;
}
