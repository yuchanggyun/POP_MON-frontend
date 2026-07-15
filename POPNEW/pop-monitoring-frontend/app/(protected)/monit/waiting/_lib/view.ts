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
  /** 좌측 정체색 액센트 바 (bg-*) */
  barClass: string;
  /** 대기일수 숫자·정체 문구 색 (text-*) */
  textClass: string;
};

/** 정체 단계 5구간 (이상(≥) 경계 5/10/30) — 카드 A안 헤드라인형 색 체계 */
export const badgeTier = (days: number | null): BadgeTier => {
  if (days == null)
    return { key: "none", label: "기준일 없음", barClass: "bg-slate-200", textClass: "text-slate-400" };
  if (days >= 30)
    return { key: "stall30", label: "30일↑ 정체", barClass: "bg-red-500", textClass: "text-red-700" };
  if (days >= 10)
    return { key: "stall10", label: "10일↑ 정체", barClass: "bg-amber-500", textClass: "text-amber-700" };
  if (days >= 5)
    return { key: "stall5", label: "5일↑ 정체", barClass: "bg-sky-400", textClass: "text-sky-700" };
  return { key: "wait", label: "5일 이내 대기", barClass: "bg-slate-300", textClass: "text-slate-600" };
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
 * 부문 행 내부 칸(span) 분배 — 위치별 대기 건수 비례, 최소 1칸,
 * 합계 = totalCols (largest remainder). 상/하단 부문 행이 같은 칸 그리드를
 * 공유하도록 하는 레이아웃 개편(2026-07-14)의 단일 출처.
 * - 섹션 수 ≥ totalCols: 전부 1칸 (합계 = 섹션 수 — 그리드가 칸 수를 따라감)
 * - 전부 0건: 균등 분배 (빈 화면 안정)
 */
export function computeColumnSpans(
  counts: number[],
  totalCols: number,
): number[] {
  const n = counts.length;
  if (n === 0) return [];
  if (n >= totalCols) return counts.map(() => 1);

  const total = counts.reduce((s, c) => s + c, 0);
  // 비례 기준 (전부 0건이면 균등) — 최소 1칸 보장을 위해 (totalCols - n)칸을
  // 비례 분배하고 기본 1칸씩 더한다
  const weights = total > 0 ? counts : counts.map(() => 1);
  const weightSum = total > 0 ? total : n;
  const extra = totalCols - n;

  const raw = weights.map((w) => (w / weightSum) * extra);
  const spans = raw.map((r) => Math.floor(r));
  let remain = extra - spans.reduce((s, v) => s + v, 0);

  // 소수 나머지 큰 순서로 잔여 칸 배분 (동률은 앞 섹션 우선 — 안정 정렬)
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (remain <= 0) break;
    spans[i] += 1;
    remain -= 1;
  }

  return spans.map((s) => s + 1);
}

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
