import {
  AtGridRowDbDto,
  AtLocationDbDto,
  AtPlanActivityDbDto,
  AtPlanRowDbDto,
  AtProcRowDbDto,
  AtStdWorkMinutesDbDto,
  AtWorkTimeDbDto,
} from './dto/internal/at-monitoring.db.dto';

export abstract class AtMonitoringRepository {
  /** 금일 작업 카드 그리드 (evdm_TPDPOPDailyWorkProcDailyWorkingQueryAt) */
  abstract findTodayGrid(factUnit: number): Promise<AtGridRowDbDto[]>;

  /** 실시간 작업 카드 그리드 (evdm_TPDPOPLiveWorkStatusQueryAT — 시작시간 포함) */
  abstract findLiveStatus(factUnit: number): Promise<AtGridRowDbDto[]>;

  /** 작업로케이션 목록 (EVDM_SPDCodeHelpPOPWorkLocation) */
  abstract findLocations(factUnit: number): Promise<AtLocationDbDto[]>;

  /** 로케이션별 생산계획 목록 (evdm_SPDNewPOPDailyMultiWorkerProdPlanQuery) */
  abstract findPlans(
    factUnit: number,
    procLocSeq: number,
    startDate: string,
    endDate: string,
  ): Promise<AtPlanRowDbDto[]>;

  /**
   * 배치판 생산계획 조회 — 전 로케이션을 1왕복으로 (로케이션 순서/정렬 보존).
   * per-location 반복(evdm_SPDNewPOPDailyMultiWorkerProdPlanQuery) union과 등가
   * (숫자 multiset 실증 2026-07-15, FU2/3/4). 원본 SP의 카테시안 결함을 등가
   * 스칼라 가드로 대체해 21s→1.1s (상세는 구현부 SQL 주석).
   */
  abstract findPlansBatch(
    factUnit: number,
    startDate: string,
    endDate: string,
    procLocSeqs: readonly number[],
  ): Promise<AtPlanRowDbDto[]>;

  /** 플랜×로케이션 공정별 수량/상태 (evdm_SPDPOPDailyWorkProcQuery_AT) */
  abstract findProcRows(
    factUnit: number,
    procLocSeq: number,
    prodPlanSeq: number,
  ): Promise<AtProcRowDbDto[]>;

  /**
   * 배치판 공정행 조회 — (plan,loc) 키 다수를 1왕복으로.
   * SP는 매 호출마다 factunit 전량 #temp를 재빌드(O(N²))하므로, 동일 로직을
   * 셋기반으로 이식해 #temp 1회 스캔 + #keys EXISTS 필터로 처리한다.
   * per-plan 반복(evdm_SPDPOPDailyWorkProcQuery_AT) 결과의 union과 등가
   * (숫자 multiset 실증 2026-07-15). 키 없으면 빈 배열.
   */
  abstract findProcRowsBatch(
    factUnit: number,
    keys: ReadonlyArray<{ procLocSeq: number; prodPlanSeq: number }>,
  ): Promise<AtProcRowDbDto[]>;

  /**
   * 지정일 작업자 세션 시각 목록 (evdm_SPDPOPDailyWorkerHistoryQueryBoard).
   * 개인 작업일지 기반이라 다일 세션도 일자별로 분해되어 반환된다.
   */
  abstract findWorkTimes(
    factUnit: number,
    dateYmd: string,
  ): Promise<AtWorkTimeDbDto[]>;

  /**
   * 플랜별 마지막 POP 작업활동일 (EVDM_TPDPOPDailyWork 직접 집계, 읽기 전용).
   * 이월 fossil 판정(60일 무활동 컷)의 기준일 원천.
   */
  abstract findLastActivityByPlan(
    factUnit: number,
  ): Promise<AtPlanActivityDbDto[]>;

  /**
   * 공정별 표준공수(분) — EVDM_TPDPOPProcTypeItem.StdWorkTime × TimeUnit 환산.
   * 납기 리스크 v2 '표준 대비 배수' 산출 원천 (2026-07-15). 마스터라 라인 무관 전량.
   */
  abstract findStdWorkMinutes(): Promise<AtStdWorkMinutesDbDto[]>;
}
