/**
 * proc-status 플랜 선별 규칙 (Phase1, 2026-07-13).
 *
 * 배경: evdm_SPDPOPDailyWorkProcQuery_AT는 플랜×로케이션 강제 등치라
 * 선별된 플랜만 공정 상세를 조회할 수 있다. 구버전 선별(활성 상태 OR 금일번호,
 * 캡 12)은 윈도우 내 '미진행' 플랜을 제외해 공정대기 뷰에 해당 플랜의
 * 대기 공정이 도달하지 못했다 (2026-07-13 실측: 선별 20 → 52, +32).
 *
 * Phase1 변경:
 * - '미진행' 종합상태 플랜을 선별에 포함 (대기 뷰 GAP 해소).
 * - 캡 12 → 30 상향 (실측 loc당 최대 13으로 구캡에서 절단 발생,
 *   14일 윈도우 × 일1건 페이스 대비 2배 이상 여유).
 * - 호출량 증가는 서비스 TTL 캐시(8s) + in-flight 공유가 흡수한다.
 *
 * 윈도우 밖(이월) 미완료 196행은 Phase2 정책(fossil 판정) 결정 대기.
 */

/** proc-status 상세 조회 대상으로 선별하는 플랜 종합상태 */
export const SELECTED_PLAN_STATUSES: ReadonlySet<string> = new Set([
  '작업중',
  '공정이상',
  '부분진행',
  '미진행',
]);

/** 로케이션당 공정 상세를 조회할 플랜 상한 (DB 보호) */
export const MAX_PLANS_PER_LOCATION = 30;

export type SelectablePlan = {
  workStatusName: string;
  prodPlanNo: string;
};

export type PlanSelection<T> = {
  /** 캡 적용 후 선별된 플랜 (입력 순서 보존) */
  selected: T[];
  /** 캡으로 절단된 건수 (0이면 무절단) */
  overflow: number;
};

/**
 * 로케이션 단위 플랜 선별: 선별 상태 OR 금일번호(todayPrefix) 매칭 후
 * 캡을 적용한다. 완료/전체완료/자동종료/중단(비금일)은 제외된다.
 */
export function selectPlansForProcStatus<T extends SelectablePlan>(
  plans: T[],
  todayPrefix: string,
  cap: number = MAX_PLANS_PER_LOCATION,
): PlanSelection<T> {
  const matched = plans.filter(
    (plan) =>
      SELECTED_PLAN_STATUSES.has(plan.workStatusName) ||
      plan.prodPlanNo.startsWith(todayPrefix),
  );
  return {
    selected: matched.slice(0, cap),
    overflow: Math.max(0, matched.length - cap),
  };
}
