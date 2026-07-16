import { LeadTimeUnitDbRow } from './lead-time.analysis.util';
import { CompletionMode } from './lead-time.completion-mode';

export abstract class LeadTimeRepository {
  /**
   * 완성 호기 단위 리드타임 행 (완성일 fromYmd 이후, READ-ONLY).
   * mode='chkinfo': 완성 = ChkInfo CompleteYN='1' MAX(CompleteDate)
   * mode='goodin' : 완성 = WorkOrder⋈GoodIn MAX(InDate)
   * 시작 = MIN(WorkingSTDate). 음수 리드타임은 SQL에서 제외하고 개수만 반환.
   */
  abstract findCompletedUnits(
    factUnit: number,
    fromYmd: string,
    mode: CompletionMode,
  ): Promise<{ rows: LeadTimeUnitDbRow[]; excludedNegative: number }>;
}
