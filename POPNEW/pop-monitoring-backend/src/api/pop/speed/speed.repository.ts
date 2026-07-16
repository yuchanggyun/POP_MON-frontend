import {
  BottleneckRow,
  CompletedLotRow,
  FlowSpeedRow,
  FlowStepRow,
  StepUnitRow,
  WeeklyTrendRow,
} from './speed.map.util';

/**
 * POP 생산속도 저장소 계약 (조회 전용).
 * 2026-07-16 구조 교정: 집계 단위가 공정흐름(ProcTypeSeq) 단일축에서
 * 흐름 → 세부공정(ProcSeq) 2계층으로 바뀌었다.
 * 구 findCycleTimes/findProcessDetail은 산식·조인이 구조적으로 깨져 있어
 * findFlowSpeeds/findFlowSteps/findStepUnits로 대체됐다.
 */
export abstract class SpeedRepository {
  /** 공정흐름 랭킹 (실작업h / 리드타임일 / 체류일 3축 분리) */
  abstract findFlowSpeeds(
    factUnit: number,
    days: number,
  ): Promise<FlowSpeedRow[]>;

  /** 흐름 내 세부공정 흐름도 (ProcTypeItem.ProcNo 순서) + 단계별 속도 */
  abstract findFlowSteps(
    factUnit: number,
    days: number,
    procTypeSeq: number,
  ): Promise<FlowStepRow[]>;

  /** 세부공정 미종결 호기 (4중키 조인 — 팬아웃 교정) */
  abstract findStepUnits(
    factUnit: number,
    procTypeSeq: number,
    procSeq: number,
  ): Promise<StepUnitRow[]>;

  /** 병목 랭킹 — 공유 계약(/monit/overview도 소비). shape 유지, 오염만 교정 */
  abstract findBottlenecks(
    factUnit: number,
    days: number,
  ): Promise<BottleneckRow[]>;

  /** 주별 평균 소요일 추이 (최근 3개월, 종료 작업 기준) */
  abstract findWeeklyTrend(factUnit: number): Promise<WeeklyTrendRow[]>;

  /**
   * 완성 로트 — DailyWork 전공정완료 기반 (완성확인 미운영 라인 대체지표).
   * 최근 days일 내 마지막 공정완료된 전량완료 로트. 목록은 최근순.
   */
  abstract findCompletedLots(
    factUnit: number,
    days: number,
  ): Promise<CompletedLotRow[]>;
}
