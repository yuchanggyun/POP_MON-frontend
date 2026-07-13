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
 * - 캡 12 → 30 상향 (실측 loc당 최대 13으로 구캡에서 절단 발생).
 *
 * Phase2 개정 (사용자 결정 2026-07-13 확정: 60일 무활동 fossil 컷 —
 * 구결정 '이월분 전부 표시'를 대체):
 * - 이월 판정 기준일 = 마지막 POP 작업활동일(EVDM_TPDPOPDailyWork 최종
 *   작업일, 작업기록 없으면 계획일). 기준일이 60일 이내면 '살아있는 이월'로
 *   대기 뷰에 포함, 넘으면 fossil — 공정상세를 조회하지 않고 카운트/목록만
 *   노출한다 (분리이지 삭제 아님 — breaker-inventory R3 관용구).
 * - 계획일 단독 컷 금지 근거(실측 2026-07-13): AT202509240003은 계획일
 *   292일 전이지만 최종 작업이 3일 전 — 계획일 윈도우만으론 유실된다.
 *   반대로 91일+ 무활동 550플랜(대부분 작업기록 전무)이 fossil 대다수.
 * - 실측(2026-07-13): 윈도우 밖 미완료 639플랜 중 60일 컷 live 51플랜
 *   (+170 plan×loc 행), fossil 588플랜. 캡 80 유지(절단 없음, overflow
 *   경고 로그로 감시). 호출량은 서비스 TTL 캐시 + in-flight 공유가 흡수.
 */

/** proc-status 상세 조회 대상으로 선별하는 플랜 종합상태 */
export const SELECTED_PLAN_STATUSES: ReadonlySet<string> = new Set([
  '작업중',
  '공정이상',
  '부분진행',
  '미진행',
]);

/** 로케이션당 공정 상세를 조회할 플랜 상한 (DB 보호) */
export const MAX_PLANS_PER_LOCATION = 80;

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
 * 상태/금일번호 매칭 (캡 미적용): 선별 상태 OR 금일번호(todayPrefix).
 * 완료/전체완료/자동종료/중단(비금일)은 제외된다.
 * 캡은 이월 fossil 분류(classifyCarryover) 후 live에만 적용해야
 * fossil이 캡을 잠식하지 않는다.
 */
export function matchPlansForProcStatus<T extends SelectablePlan>(
  plans: T[],
  todayPrefix: string,
): T[] {
  return plans.filter(
    (plan) =>
      SELECTED_PLAN_STATUSES.has(plan.workStatusName) ||
      plan.prodPlanNo.startsWith(todayPrefix),
  );
}

/** live 플랜 캡 적용 (입력 순서 보존, 초과분은 overflow로 보고) */
export function applyPlanCap<T>(
  plans: T[],
  cap: number = MAX_PLANS_PER_LOCATION,
): PlanSelection<T> {
  return {
    selected: plans.slice(0, cap),
    overflow: Math.max(0, plans.length - cap),
  };
}

/**
 * 로케이션 단위 플랜 선별: 매칭 후 캡 적용 (매칭+캡 일괄 — 이월 분류가
 * 필요 없는 호출자용. proc-status 빌드는 match → classify → cap 순서 사용).
 */
export function selectPlansForProcStatus<T extends SelectablePlan>(
  plans: T[],
  todayPrefix: string,
  cap: number = MAX_PLANS_PER_LOCATION,
): PlanSelection<T> {
  return applyPlanCap(matchPlansForProcStatus(plans, todayPrefix), cap);
}

/** 플랜번호 'AT'+yyyymmdd+seq 실측 패턴에서 계획일 추출 (불일치 시 null) */
const planDateOf = (prodPlanNo: string): string | null => {
  const ymd = prodPlanNo.slice(2, 10);
  return /^\d{8}$/.test(ymd) ? ymd : null;
};

export type CarryoverPlan = SelectablePlan & { prodPlanSeq: number };

export type CarryoverClassification<T> = {
  /** 대기 뷰에 포함할 플랜 (신선윈도우 내 + 살아있는 이월) — 입력 순서 보존 */
  live: T[];
  /** 60일 무활동 fossil — 공정상세 미조회, 카운트/목록만 노출 */
  fossil: T[];
};

/**
 * 이월 fossil 분류 (사용자 결정 2026-07-13: 60일 무활동 컷).
 * - 계획일이 freshStartYmd 이후면 live (신선윈도우 내 — 활동 무관).
 * - 밖이면 기준일 = max(마지막 작업활동일, 계획일). cutoffYmd 이상이면
 *   live(살아있는 이월), 미만이면 fossil.
 * - 플랜번호가 날짜 패턴이 아니면 안전하게 live 취급 (fresh 관용구 동일 —
 *   오분류로 화면에서 유실시키지 않는다).
 */
export function classifyCarryover<T extends CarryoverPlan>(
  plans: T[],
  freshStartYmd: string,
  cutoffYmd: string,
  lastActivityByPlanSeq: ReadonlyMap<number, string>,
): CarryoverClassification<T> {
  const live: T[] = [];
  const fossil: T[] = [];
  for (const plan of plans) {
    const planDate = planDateOf(plan.prodPlanNo);
    if (planDate == null || planDate >= freshStartYmd) {
      live.push(plan);
      continue;
    }
    const lastActivity = lastActivityByPlanSeq.get(plan.prodPlanSeq) ?? '';
    const refDate = lastActivity > planDate ? lastActivity : planDate;
    (refDate >= cutoffYmd ? live : fossil).push(plan);
  }
  return { live, fossil };
}

/** archive 유지 대상 상태 — 살아있는 이월 중 현재 미작업분 (실측 2026-07-13) */
const ARCHIVE_STATUSES: ReadonlySet<string> = new Set(['미진행', '부분진행']);

export type PlanPartition<T> = {
  /** 매 리빌드마다 공정상세를 새로 조회할 플랜 */
  fresh: T[];
  /** 장TTL 캐시로 공정상세를 재사용할 이월 플랜 */
  archive: T[];
};

/**
 * 2계층 캐시 분류 (classifyCarryover 통과 후의 live 플랜 대상):
 * 플랜번호의 일자(AT+yyyymmdd 실측 패턴)가 신선윈도우 시작일 이전이고
 * 상태가 미진행/부분진행이면 archive(살아있는 이월 중 현재 미작업분 —
 * 상세 변화가 드물어 장TTL 재사용). 그 외(윈도우 내, 작업중/공정이상으로
 * 재작업 감지, 날짜 패턴 불일치)는 안전하게 fresh로 취급한다.
 * fossil은 공정상세를 아예 조회하지 않으므로 여기 도달하지 않는다.
 */
export function partitionPlansByFreshness<T extends SelectablePlan>(
  plans: T[],
  freshStartYmd: string,
): PlanPartition<T> {
  const fresh: T[] = [];
  const archive: T[] = [];
  for (const plan of plans) {
    const dateYmd = plan.prodPlanNo.slice(2, 10);
    const isArchive =
      /^\d{8}$/.test(dateYmd) &&
      dateYmd < freshStartYmd &&
      ARCHIVE_STATUSES.has(plan.workStatusName);
    (isArchive ? archive : fresh).push(plan);
  }
  return { fresh, archive };
}
