import {
  BottleneckRow,
  CycleTimeRow,
  DistributionRow,
  WaitingDetailRow,
  WeeklyTrendRow,
} from './speed.map.util';

export abstract class SpeedRepository {
  /** 공정별 사이클타임 — DailyWorker 세션 MIN(Fr)~MAX(To), WorkSeq 단위 (구버전 #7 이식, 기간 파라미터화) */
  abstract findCycleTimes(
    factUnit: number,
    days: number,
  ): Promise<CycleTimeRow[]>;

  /** 병목 랭킹 — 공정별 소요일 AVG/MAX + 대기·중단/진행/완료 카운트 (판정 교정 이식) */
  abstract findBottlenecks(
    factUnit: number,
    days: number,
  ): Promise<BottleneckRow[]>;

  /** 주별 평균 소요일 추이 (최근 3개월, 작업완료 기준) */
  abstract findWeeklyTrend(factUnit: number): Promise<WeeklyTrendRow[]>;

  /** 공정 드릴다운 — 미종결 호기 목록 + 소요일 버킷 분포 */
  abstract findProcessDetail(
    factUnit: number,
    procTypeSeq: number,
  ): Promise<{
    waitingList: WaitingDetailRow[];
    distribution: DistributionRow[];
  }>;
}
