// app/(protected)/monit/hed/wip/_lib/layout.ts
// WipData × WipLayout → 보드 배치. 순수함수 (렌더 밖 로직만).
import type { WipLayout, WipSlot } from "../_config/types";
import type { WipData, WipUnit } from "./types";

export type SlotView = { slot: WipSlot; units: WipUnit[] };
export type OtherGroup = { procLocSeq: number; procLocName: string; units: WipUnit[] };
export type BoardView = {
  slots: SlotView[];
  others: OtherGroup[];
  /** 현재 토글 기준 화면에 보이는 카드 수 */
  shownUnits: number;
  /** 이 사업부의 화석 카드 수 (토글 라벨용) */
  fossilCount: number;
};

/**
 * live 먼저 · fossil 말미. 각 그룹은 staleDays DESC.
 * 통합칸(CP '기타공정' = 5개 위치)은 위치별 DESC 목록을 합치므로 이어붙이기만으론
 * 전역 DESC가 깨진다 → 재정렬 필수(스펙 §6 "정체일수 내림차순").
 * filter()가 새 배열을 주므로 sort()는 입력을 변형하지 않는다. 동점은 안정 정렬로 API 순서 유지.
 */
const order = (units: WipUnit[], showFossil: boolean): WipUnit[] => {
  const byStaleDesc = (a: WipUnit, b: WipUnit) => b.staleDays - a.staleDays;
  const live = units.filter((u) => !u.fossil).sort(byStaleDesc);
  const fossils = showFossil ? units.filter((u) => u.fossil).sort(byStaleDesc) : [];
  return [...live, ...fossils];
};

export const buildBoard = (
  layout: WipLayout,
  data: WipData | null,
  showFossil: boolean,
): BoardView => {
  const locations = data?.locations ?? [];
  const bySeq = new Map(locations.map((l) => [l.procLocSeq, l]));
  const claimed = new Set<number>();

  const slots: SlotView[] = layout.slots.map((slot) => {
    const units: WipUnit[] = [];
    for (const seq of slot.procLocSeqs) {
      claimed.add(seq);
      const loc = bySeq.get(seq);
      if (loc) units.push(...loc.units);
    }
    return { slot, units: order(units, showFossil) };
  });

  const others: OtherGroup[] = locations
    .filter((l) => !claimed.has(l.procLocSeq))
    .map((l) => ({
      procLocSeq: l.procLocSeq,
      procLocName: l.procLocName,
      units: order(l.units, showFossil),
    }))
    .filter((o) => o.units.length > 0);

  const shownUnits =
    slots.reduce((s, x) => s + x.units.length, 0) +
    others.reduce((s, x) => s + x.units.length, 0);
  const fossilCount = locations.reduce(
    (s, l) => s + l.units.filter((u) => u.fossil).length,
    0,
  );

  return { slots, others, shownUnits, fossilCount };
};
