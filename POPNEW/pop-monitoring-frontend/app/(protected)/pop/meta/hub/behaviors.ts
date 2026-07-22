// app/(protected)/pop/meta/hub/behaviors.ts
// 허브 전용 로컬 유틸 — §3.1 6단계 등록순서 정의(계획 원문 그대로) + 결측 배지 판정 + usage 정렬/배지.
// 스튜디오(template-studio)와 결측 없이 스타일만 유사하지만, 병행 리뷰 중인 다른 에이전트 디렉터리와의
// import 결합을 피하기 위해 상태 배지 등은 이 파일에 자체 미러한다(교차 디렉터리 의존 금지).

import type { HubStepsCounts, HubUsageEntry } from "./_lib/api";

/** §3.1 등록 순서 6단계 — 계획 원문 그대로 사용(창작 금지). */
export interface StepDef {
  no: string;
  title: string;
  predecessor: string;
  href: string;
  count: (steps: HubStepsCounts) => number;
  missingBadge?: (steps: HubStepsCounts) => string | null;
}

export const STEP_DEFS: StepDef[] = [
  {
    no: "①",
    title: "공정로케이션",
    predecessor: "선행 없음",
    href: "/pop/base/location",
    count: (s) => s.locations,
  },
  {
    no: "②",
    title: "공정명 마스터",
    predecessor: "선행 없음",
    href: "/pop/base/base-process",
    count: (s) => s.processes,
  },
  {
    no: "③",
    title: "공정흐름유형 + Item",
    predecessor: "②선행",
    href: "/pop/base/proc-type",
    count: (s) => s.procTypes,
    missingBadge: (s) => (s.procTypesWithoutItems > 0 ? `Item 없는 유형 ${s.procTypesWithoutItems}` : null),
  },
  {
    no: "④",
    title: "공정명 디테일 매핑",
    predecessor: "①+③선행",
    href: "/pop/base/base-process",
    count: (s) => s.mappings,
  },
  {
    no: "⑤",
    title: "공정템플릿 + Item",
    predecessor: "③선행 + 품목중분류",
    href: "/pop/base/proc-template",
    count: (s) => s.templates,
    missingBadge: (s) => (s.templatesWithoutItems > 0 ? `Item 없는 템플릿 ${s.templatesWithoutItems}` : null),
  },
  {
    no: "⑥",
    title: "공정템플릿계획",
    predecessor: "⑤선행",
    href: "/pop/base/proc-template-plan",
    count: (s) => s.schedules,
  },
];

/** usage 상위 N건(planCount 내림차순) — 동률 시 templateSeq 오름차순으로 안정 정렬. */
export function topUsageByPlanCount(usage: HubUsageEntry[], limit: number): HubUsageEntry[] {
  return [...usage]
    .sort((a, b) => b.planCount - a.planCount || a.templateSeq - b.templateSeq)
    .slice(0, limit);
}

/** 상태 배지: D=초안/A=활성/R=폐기(스튜디오와 동일 매핑, 로컬 미러). version/status가 null이면 '—'.
 *  Steelworks Console 토큰: D=info(파랑) · A=pmx-chip-new(페트롤) · R=neutral(회색 아웃라인). */
const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  D: { label: "초안", cls: "pmx-chip pmx-chip-info" },
  A: { label: "활성", cls: "pmx-chip pmx-chip-new" },
  R: { label: "폐기", cls: "pmx-chip pmx-chip-neutral" },
};
const UNKNOWN_STATUS_BADGE = { label: "?", cls: "pmx-chip pmx-chip-neutral" };

export function statusBadge(status: string | null): { label: string; cls: string } | null {
  if (status == null) return null;
  return STATUS_BADGE[status] ?? UNKNOWN_STATUS_BADGE;
}

/** R1/R2 위반 배지 스타일 — R1=amber(pmx-chip-mod) · R2=info(pmx-chip-info). */
export function ruleBadgeCls(rule: "R1" | "R2"): string {
  return rule === "R1" ? "pmx-chip pmx-chip-mod" : "pmx-chip pmx-chip-info";
}
