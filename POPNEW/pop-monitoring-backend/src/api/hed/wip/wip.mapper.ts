/** 순수 함수 — 공정별 재공(WIP) 보드 조립. SQL 밖 로직만 (READ-ONLY 화면) */

export type WipGroup = 'jegwan' | 'assembly';

/** 화석 컷: 정체 60일 초과는 기본 숨김 (스펙 §3-1) */
export const FOSSIL_DAYS = 60;

/** 위치명 기반 공정그룹 (스펙 §5-7) */
export const classifyGroup = (procLocName: string): WipGroup =>
  procLocName.includes('제관') ? 'jegwan' : 'assembly';

export interface LocRaw {
  procLocSeq: number;
  procLocName: string;
}
export interface UnitRaw {
  prodPlanSeq: number;
  procLocSeq: number | null;
  model: string;
  serialNo: string;
  prodPlanNo: string;
  lastActDate: string;
  staleDays: number;
}
export interface WipUnit {
  prodPlanSeq: number;
  model: string;
  serialNo: string;
  lastActDate: string;
  staleDays: number;
  fossil: boolean;
}
export interface WipLocation {
  procLocSeq: number;
  procLocName: string;
  group: WipGroup;
  units: WipUnit[];
}
export interface WipBoard {
  locations: WipLocation[];
  liveUnits: number;
  fossilUnits: number;
  unmappedUnits: number;
}

/** 위치 버킷팅 + live/fossil/미매핑 요약. units 입력 순서(staleDays DESC) 보존 */
export const buildBoard = (
  locs: LocRaw[],
  units: UnitRaw[],
  useLotNo: boolean,
): WipBoard => {
  const buckets = new Map<number, WipUnit[]>(locs.map((l) => [l.procLocSeq, []]));
  let liveUnits = 0;
  let fossilUnits = 0;
  let unmappedUnits = 0;
  for (const u of units) {
    const bucket = u.procLocSeq == null ? undefined : buckets.get(u.procLocSeq);
    if (!bucket) {
      unmappedUnits += 1;
      continue;
    }
    const staleDays = Math.max(0, u.staleDays);
    const fossil = staleDays > FOSSIL_DAYS;
    if (fossil) fossilUnits += 1;
    else liveUnits += 1;
    bucket.push({
      prodPlanSeq: u.prodPlanSeq,
      model: (u.model ?? '').trim(),
      serialNo: ((useLotNo ? u.prodPlanNo : u.serialNo) ?? '').trim(),
      lastActDate: u.lastActDate,
      staleDays,
      fossil,
    });
  }
  return {
    locations: locs.map((l) => ({
      procLocSeq: l.procLocSeq,
      procLocName: l.procLocName,
      group: classifyGroup(l.procLocName),
      units: buckets.get(l.procLocSeq) ?? [],
    })),
    liveUnits,
    fossilUnits,
    unmappedUnits,
  };
};
