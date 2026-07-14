// app/(protected)/monit/waiting/_lib/view.ts
// 뷰 파생 순수함수 — 뱃지 tier, 부문→위치 그룹핑 (스펙 §3.3/§3.4)

import type {
  Division,
  DivisionFilter,
  WaitingCardData,
  WaitingData,
  WaitingLocation,
} from "./types";

export type BadgeTier = {
  key: "wait" | "stall5" | "stall10" | "stall30" | "none";
  label: string;
  className: string;
};

/** 정체 뱃지 4단계 (목업 확정 — 이상(≥) 경계 5/10/30) */
export const badgeTier = (days: number | null): BadgeTier => {
  if (days == null)
    return {
      key: "none",
      label: "기준일 없음",
      className: "border border-slate-300 bg-white text-slate-500",
    };
  if (days >= 30)
    return { key: "stall30", label: "30일 이상 정체", className: "bg-red-100 text-red-700" };
  if (days >= 10)
    return { key: "stall10", label: "10일 이상 정체", className: "bg-amber-100 text-amber-700" };
  if (days >= 5)
    return { key: "stall5", label: "5일 이상 정체", className: "bg-sky-100 text-sky-700" };
  return { key: "wait", label: "5일 이내 대기", className: "bg-slate-100 text-slate-600" };
};

export const DIVISION_LABELS: Record<Division, string> = {
  fab: "제관",
  asm: "조립",
  unknown: "기타",
};

export type LocationSectionVM = {
  procLocSeq: number;
  procLocName: string;
  cards: WaitingCardData[];
};

export type DivisionGroupVM = {
  key: Division;
  label: string;
  sections: LocationSectionVM[];
};

export type WaitingView = {
  groups: DivisionGroupVM[];
  /** 위치 목록에 없는 procLocSeq 카드 — 유실 금지 보존 섹션 */
  unmatched: WaitingCardData[];
  totalCount: number;
};

const DIVISION_ORDER: readonly Division[] = ["fab", "asm", "unknown"];

/**
 * 부문 필터 적용 뷰: division → 위치 섹션(카드는 서버 정렬 순서 유지).
 * - fab/asm 그룹은 필터에 맞으면 위치가 빈 카드여도 컬럼을 보여준다(빈 상태 표기).
 * - unknown 그룹은 카드가 있을 때만 노출.
 * - 위치 미매칭 카드는 필터와 무관하게 unmatched로 항상 보존.
 */
export function buildView(
  data: WaitingData,
  division: DivisionFilter,
): WaitingView {
  const locSeqs = new Set(data.locations.map((l) => l.procLocSeq));
  const cardsByLoc = new Map<number, WaitingCardData[]>();
  for (const card of data.cards) {
    const list = cardsByLoc.get(card.procLocSeq);
    if (list) list.push(card);
    else cardsByLoc.set(card.procLocSeq, [card]);
  }

  const wanted: readonly Division[] =
    division === "all" ? DIVISION_ORDER : [division];

  const groups: DivisionGroupVM[] = wanted
    .map((key) => {
      const locs = data.locations.filter((l) => l.division === key);
      const sections = locs.map((loc: WaitingLocation): LocationSectionVM => ({
        procLocSeq: loc.procLocSeq,
        procLocName: loc.procLocName,
        cards: cardsByLoc.get(loc.procLocSeq) ?? [],
      }));
      return { key, label: DIVISION_LABELS[key], sections };
    })
    .filter((group) =>
      group.key === "unknown"
        ? group.sections.some((s) => s.cards.length > 0)
        : group.sections.length > 0,
    );

  const unmatched = data.cards.filter((c) => !locSeqs.has(c.procLocSeq));
  const grouped = groups.reduce(
    (n, g) => n + g.sections.reduce((m, s) => m + s.cards.length, 0),
    0,
  );

  return { groups, unmatched, totalCount: grouped + unmatched.length };
}
