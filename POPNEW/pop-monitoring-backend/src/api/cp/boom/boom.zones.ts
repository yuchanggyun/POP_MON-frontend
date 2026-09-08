import { OUTSRC_PROFILES } from '../../outsrc/outsrc.profiles';

/**
 * CP 붐제관 모니터링 — 구역 상수.
 *
 * ★ 순서는 **공정 흐름**이다(번호 순이 아니다). 절단·절단가공(104·105)은 나중에 생겼지만
 *   흐름상 제관보다 앞이라 맨 왼쪽이다. 화면 블록 순서·대기일수의 「선행 구역」이 전부 이 배열을 따른다.
 *   흐름의 정본은 TS75/TS76 템플릿 `EVDM_TPDPOPTemplateItem.ProcNo` 이며 외주 현황 `ZONE_COLUMNS` 와 같다.
 */
export const BOOM_FLOW: readonly number[] = [104, 105, 97, 98, 99, 100, 101, 102, 103];
export const BOOM_ZONE_SET: ReadonlySet<number> = new Set(BOOM_FLOW);

/** 단(段) 축이 없는 구역 — 절단·절단가공은 호기 전체에 한 번 일어난다(공정 1개, IsLastProc=1). */
const STEPLESS_ZONES: ReadonlySet<number> = new Set([104, 105]);

/** 블록 accent — 기존 `monitoringLayout.ts` 팔레트 톤을 따른다. 텍스트용 다크 변형은 프런트 `accentTextColor` 가 처리. */
const ZONE_ACCENT: Record<number, string> = {
  104: '#6B7280', 105: '#4B5563', 97: '#805AD5', 98: '#2B6CB0', 99: '#3A7CA5',
  100: '#D97706', 101: '#059669', 102: '#4C6FFF', 103: '#B7791F',
};

export interface BoomZoneMeta {
  procLocSeq: number;
  name: string;
  vendorNames: string[];
  stepless: boolean;
  accent: string;
}

/**
 * 구역 메타 — 이름·업체는 **외주 프로필 상수에서 유도**한다(복제하지 않는다).
 * 프로필에 없는 구역이 흐름에 있으면 이름을 번호로 두고 업체를 비운다 — 감추지 않는다.
 */
export function boomZoneMetas(): BoomZoneMeta[] {
  return BOOM_FLOW.map((z) => {
    const names = new Set<string>();
    let name = String(z);
    for (const p of OUTSRC_PROFILES) {
      if (p.family !== 'boom') continue;
      const zone = p.zones.find((x) => x.procLocSeq === z);
      if (!zone) continue;
      name = zone.procName;
      names.add(p.vendorName);
    }
    return {
      procLocSeq: z,
      name,
      vendorNames: [...names],
      stepless: STEPLESS_ZONES.has(z),
      accent: ZONE_ACCENT[z] ?? '#6B7280',
    };
  });
}

/**
 * 선행 구역 — `present`(그 호기가 계획행을 가진 구역 집합) 안에서 흐름상 바로 앞.
 * 호기 지시(TS75)는 절단 2구역이 없으므로 제관이 첫 구역이 되고, 세트 지시(TS76)는 절단이 첫 구역이 된다.
 */
export function prevZoneOf(zone: number, present: ReadonlySet<number>): number | null {
  const idx = BOOM_FLOW.indexOf(zone);
  if (idx < 0) return null;
  for (let i = idx - 1; i >= 0; i -= 1) {
    if (present.has(BOOM_FLOW[i])) return BOOM_FLOW[i];
  }
  return null;
}
