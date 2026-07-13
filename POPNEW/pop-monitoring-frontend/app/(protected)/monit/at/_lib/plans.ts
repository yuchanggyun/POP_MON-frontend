// app/(protected)/monit/at/_lib/plans.ts

import {
  LOCATION_SECTIONS,
  UNMATCHED_ACCENT,
  UNMATCHED_NAME,
  UNMATCHED_TINT,
} from "./constants";
import { normalizeProcName } from "./parse";
import type {
  AtPlanDeliveryRisk,
  AtPlanRow,
  AtProcRow,
  AtProcStatus,
} from "./types";

/**
 * 계획진행 뷰 데이터 정의 (2026-07-06 proc-status 실측 근거):
 * - plans[] 1행 = 생산계획 × 위치(부품 라인). 같은 prodPlanNo가 4개 위치에
 *   각각 존재하며 (예: 24행 = 6계획 × 4위치) 위치별로 품목/상태가 다르다.
 * - "플랜 단위 행" = plans[] 원본 행 그대로 (누락/병합 없음 — 전수 대조 기준).
 * - 행의 공정 스텝 = procs[] 중 (prodPlanSeq, procLocSeq) 일치 행 전부.
 *   procTypeProcNo 오름차순 나열 — 단, procNo는 실행 순서 제약이 아님
 *   (부품별 병렬공정 반례 7건 실측, waiting.ts 주석 참조). 연결선 없이 나열만.
 */

/** 플랜 행 정렬용 상태 랭크: 작업중 → 부분진행 → 미진행 → 전체완료 → 기타 */
const PLAN_STATUS_ORDER: Record<string, number> = {
  작업중: 0,
  부분진행: 1,
  미진행: 2,
  전체완료: 3,
  완료: 3,
};
const PLAN_STATUS_FALLBACK_ORDER = 4;

/** 집계 밴드 표기 순서 (전체 제외) */
export const PLAN_STATUS_KEYS = [
  "작업중",
  "부분진행",
  "미진행",
  "전체완료",
] as const;
export type AtPlanStatusKey = (typeof PLAN_STATUS_KEYS)[number];

const DONE_STATUSES = new Set(["전체완료", "완료"]);

export type AtPlanStep = {
  key: string;
  /** 공정 순번 원문 (정렬은 숫자 변환값) — 실행 순서 제약 아님 */
  procNo: string | null;
  /** AT_ 접두 제거 정규화 공정명 */
  procName: string;
  workStatusName: string;
  procError: boolean;
  plannedQty: number;
  completedQty: number;
};

export type AtPlanCard = {
  key: string;
  prodPlanSeq: number;
  prodPlanNo: string;
  procLocSeq: number;
  /** 위치 표시명 (고정 4구역 외는 원본 procLocName 또는 미분류) */
  locName: string;
  locAccent: string;
  locTint: string;
  modelName: string;
  itemNo: string;
  itemName: string;
  /** 플랜 행(plans[]) 원본 상태 — 뱃지 표기용 (파생 금지) */
  workStatusName: string;
  plannedQty: number;
  /** 플랜 레벨 실적수량 — plans[] 미매칭 고아 행은 null */
  actualQty: number | null;
  steps: AtPlanStep[];
  doneSteps: number;
  /** 스텝 중 최소 계획시작일 yyyymmdd — 없으면 null */
  startDate: string | null;
  /** plans[] 원본에 없는 고아 proc 그룹에서 합성된 행 여부 */
  isOrphan: boolean;
  /** 납기 지연 리스크 (백엔드 규칙 v1) — 고아 합성행/구백엔드는 null */
  deliveryRisk: AtPlanDeliveryRisk | null;
};

export type AtPlansView = {
  cards: AtPlanCard[];
  /** plans[] 원본 행수 (전수 대조: 렌더 카드 중 비고아 수와 일치해야 함) */
  planRowCount: number;
  /** 카드에 배치된 스텝 총수 (전수 대조: procs[] 행수와 일치해야 함) */
  procCount: number;
  /** 플랜 행 상태별 카운트 (집계 밴드) */
  statusCounts: Record<AtPlanStatusKey, number>;
  /** PLAN_STATUS_KEYS 외 상태의 플랜 행수 (유실 감지) */
  otherStatusCount: number;
  /** 납기리스크 카운트 (백엔드 delivery 요약) — 구백엔드는 null (밴드 숨김) */
  riskCounts: { risk: number; warn: number; ok: number; excluded: number } | null;
};

const groupKey = (row: { prodPlanSeq: number; procLocSeq: number }): string =>
  `${row.prodPlanSeq}:${row.procLocSeq}`;

const statusRank = (name: string): number =>
  PLAN_STATUS_ORDER[name] ?? PLAN_STATUS_FALLBACK_ORDER;

/** 위치 표시 순서 (고정 4구역 → 그 외) — 동일 상태·동일 플랜번호 내 3차 정렬 */
const locRank = (procLocSeq: number): number => {
  const idx = LOCATION_SECTIONS.findIndex((d) => d.procLocSeq === procLocSeq);
  return idx === -1 ? LOCATION_SECTIONS.length : idx;
};

const toStep = (proc: AtProcRow): AtPlanStep => ({
  key: `${proc.procTypeSeq ?? "t"}:${proc.procSeq ?? proc.procName}:${proc.procTypeProcNo ?? ""}`,
  procNo: proc.procTypeProcNo,
  procName: normalizeProcName(proc.procName),
  workStatusName: proc.workStatusName,
  procError: proc.procError,
  plannedQty: proc.plannedQty,
  completedQty: proc.completedQty,
});

const stepOrder = (a: AtPlanStep, b: AtPlanStep): number => {
  const byNo = Number(a.procNo ?? 0) - Number(b.procNo ?? 0);
  if (byNo !== 0) return byNo;
  return a.procName.localeCompare(b.procName);
};

const cardOrder = (a: AtPlanCard, b: AtPlanCard): number => {
  const byStatus = statusRank(a.workStatusName) - statusRank(b.workStatusName);
  if (byStatus !== 0) return byStatus;
  const byPlanNo = b.prodPlanNo.localeCompare(a.prodPlanNo); // 내림차순
  if (byPlanNo !== 0) return byPlanNo;
  return locRank(a.procLocSeq) - locRank(b.procLocSeq);
};

const minStartDate = (procs: AtProcRow[]): string | null =>
  procs.reduce<string | null>((min, proc) => {
    if (!proc.startDate) return min;
    return min === null || proc.startDate < min ? proc.startDate : min;
  }, null);

const buildCard = (
  plan: AtPlanRow,
  procs: AtProcRow[],
  locNameBySeq: Map<number, string>,
): AtPlanCard => {
  const def = LOCATION_SECTIONS.find((d) => d.procLocSeq === plan.procLocSeq);
  const steps = procs.map(toStep).sort(stepOrder);
  return {
    key: groupKey(plan),
    prodPlanSeq: plan.prodPlanSeq,
    prodPlanNo: plan.prodPlanNo,
    procLocSeq: plan.procLocSeq,
    locName:
      def?.name ?? locNameBySeq.get(plan.procLocSeq) ?? UNMATCHED_NAME,
    locAccent: def?.accent ?? UNMATCHED_ACCENT,
    locTint: def?.tint ?? UNMATCHED_TINT,
    modelName: plan.modelName,
    itemNo: plan.itemNo,
    itemName: plan.itemName,
    workStatusName: plan.workStatusName,
    plannedQty: plan.plannedQty,
    actualQty: plan.actualQty,
    steps,
    doneSteps: steps.filter((s) => DONE_STATUSES.has(s.workStatusName)).length,
    startDate: minStartDate(procs),
    isOrphan: false,
    deliveryRisk: plan.deliveryRisk ?? null,
  };
};

/** plans[]에 없는 (플랜, 위치) proc 그룹 → 합성 행 (데이터 유실 방지) */
const buildOrphanCard = (
  procs: AtProcRow[],
  locNameBySeq: Map<number, string>,
): AtPlanCard => {
  const first = procs[0];
  const def = LOCATION_SECTIONS.find((d) => d.procLocSeq === first.procLocSeq);
  const steps = procs.map(toStep).sort(stepOrder);
  return {
    key: groupKey(first),
    prodPlanSeq: first.prodPlanSeq,
    prodPlanNo: first.prodPlanNo,
    procLocSeq: first.procLocSeq,
    locName:
      def?.name ?? locNameBySeq.get(first.procLocSeq) ?? UNMATCHED_NAME,
    locAccent: def?.accent ?? UNMATCHED_ACCENT,
    locTint: def?.tint ?? UNMATCHED_TINT,
    modelName: first.modelName,
    itemNo: "",
    itemName: "",
    workStatusName: "",
    plannedQty: first.plannedQty,
    actualQty: null,
    steps,
    doneSteps: steps.filter((s) => DONE_STATUSES.has(s.workStatusName)).length,
    startDate: minStartDate(procs),
    isOrphan: true,
    deliveryRisk: null,
  };
};

/** proc-status → 플랜(×위치) 진행 카드 목록 + 상태 집계 */
export function buildPlansView(procStatus: AtProcStatus | null): AtPlansView {
  const plans = procStatus?.plans ?? [];
  const procs = procStatus?.procs ?? [];
  const locNameBySeq = new Map(
    (procStatus?.locations ?? []).map((loc) => [
      loc.procLocSeq,
      loc.procLocName.replace(/^AT_BREAKER_/, "").replace(/^AT_/, ""),
    ]),
  );

  const procsByGroup = new Map<string, AtProcRow[]>();
  procs.forEach((proc) => {
    const key = groupKey(proc);
    const group = procsByGroup.get(key);
    if (group) {
      procsByGroup.set(key, [...group, proc]);
    } else {
      procsByGroup.set(key, [proc]);
    }
  });

  const consumed = new Set<string>();
  const planCards = plans.map((plan) => {
    const key = groupKey(plan);
    consumed.add(key);
    return buildCard(plan, procsByGroup.get(key) ?? [], locNameBySeq);
  });

  const orphanCards = [...procsByGroup.entries()]
    .filter(([key]) => !consumed.has(key))
    .map(([, group]) => buildOrphanCard(group, locNameBySeq));

  const cards = [...planCards, ...orphanCards].sort(cardOrder);

  const statusCounts: Record<AtPlanStatusKey, number> = {
    작업중: 0,
    부분진행: 0,
    미진행: 0,
    전체완료: 0,
  };
  let otherStatusCount = 0;
  planCards.forEach((card) => {
    const key =
      card.workStatusName === "완료" ? "전체완료" : card.workStatusName;
    if (key in statusCounts) {
      statusCounts[key as AtPlanStatusKey] += 1;
    } else {
      otherStatusCount += 1;
    }
  });

  return {
    cards,
    planRowCount: plans.length,
    procCount: cards.reduce((sum, card) => sum + card.steps.length, 0),
    statusCounts,
    otherStatusCount,
    riskCounts: procStatus?.delivery?.riskCounts ?? null,
  };
}
