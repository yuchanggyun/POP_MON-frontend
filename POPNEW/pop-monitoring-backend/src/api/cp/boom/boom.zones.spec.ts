import { BOOM_FLOW, boomZoneMetas, prevZoneOf } from './boom.zones';
import { OUTSRC_ZONES } from '../../outsrc/outsrc.profiles';

describe('붐제관 구역 상수', () => {
  it('흐름 순 9구역 — 절단·절단가공이 제관보다 앞', () => {
    expect(BOOM_FLOW).toEqual([104, 105, 97, 98, 99, 100, 101, 102, 103]);
  });

  it('메타 — 이름·업체·단 축 유무가 외주 프로필에서 유도된다', () => {
    const metas = boomZoneMetas();
    expect(metas.map((m) => m.procLocSeq)).toEqual([...BOOM_FLOW]);
    const byZone = new Map(metas.map((m) => [m.procLocSeq, m]));
    expect(byZone.get(97)).toMatchObject({ name: '제관', vendorNames: ['성현테크'], stepless: false });
    expect(byZone.get(103)?.vendorNames).toEqual(['동연', '리빌리티']);
    expect(byZone.get(104)).toMatchObject({ name: '절단', vendorNames: ['강호산업'], stepless: true });
    expect(byZone.get(105)).toMatchObject({ name: '절단가공', stepless: true });
    for (const m of metas) expect(m.accent).toMatch(/^#[0-9A-F]{6}$/);
  });

  it('선행 구역 — 그 호기가 가진 구역 중 흐름상 바로 앞', () => {
    const boomOnly = new Set([97, 98, 99, 100, 101, 102, 103]);
    expect(prevZoneOf(97, boomOnly)).toBeNull(); // 호기 지시의 첫 구역
    expect(prevZoneOf(98, boomOnly)).toBe(97);
    expect(prevZoneOf(103, boomOnly)).toBe(102);
    const setOnly = new Set([104, 105]);
    expect(prevZoneOf(104, setOnly)).toBeNull();
    expect(prevZoneOf(105, setOnly)).toBe(104);
    expect(prevZoneOf(999, boomOnly)).toBeNull(); // 흐름 밖
  });

  it('구역 집합 — OUTSRC_ZONES.boom 과 어긋나지 않는다(드리프트 가드)', () => {
    expect(new Set(BOOM_FLOW)).toEqual(new Set(OUTSRC_ZONES.boom));
  });
});
