import { buildBoard, classifyGroup, FOSSIL_DAYS, LocRaw, UnitRaw } from './wip.mapper';

const LOCS: LocRaw[] = [
  { procLocSeq: 14, procLocName: 'FE_도장 전 바디' },
  { procLocSeq: 28, procLocName: 'FE_사다리 사다리제관' },
];

const unit = (over: Partial<UnitRaw>): UnitRaw => ({
  prodPlanSeq: 1,
  procLocSeq: 14,
  model: 'ERL53U',
  serialNo: '2026009',
  prodPlanNo: 'AT202607010001',
  lastActDate: '20260707',
  staleDays: 7,
  ...over,
});

describe('classifyGroup', () => {
  it("'제관' 포함 위치는 jegwan, 그 외 assembly", () => {
    expect(classifyGroup('FE_사다리 사다리제관')).toBe('jegwan');
    expect(classifyGroup('FE_굴절붐 굴절붐 제관')).toBe('jegwan');
    expect(classifyGroup('FE_도장 전 바디')).toBe('assembly');
    expect(classifyGroup('CP_BP_메인조립')).toBe('assembly');
  });
});

describe('buildBoard', () => {
  it('위치 버킷팅: 각 유닛이 자기 위치 컬럼에 담기고 빈 위치는 units=[]', () => {
    const b = buildBoard(LOCS, [unit({ prodPlanSeq: 1, procLocSeq: 14 })], false);
    expect(b.locations).toHaveLength(2);
    expect(b.locations[0].procLocSeq).toBe(14);
    expect(b.locations[0].units).toHaveLength(1);
    expect(b.locations[0].units[0].prodPlanSeq).toBe(1);
    expect(b.locations[1].units).toHaveLength(0);
    expect(b.locations[1].group).toBe('jegwan');
  });

  it('화석 분리: staleDays 60은 live, 61은 fossil (컷 = 60일 초과)', () => {
    const b = buildBoard(
      LOCS,
      [unit({ prodPlanSeq: 1, staleDays: 60 }), unit({ prodPlanSeq: 2, staleDays: 61 })],
      false,
    );
    expect(FOSSIL_DAYS).toBe(60);
    expect(b.liveUnits).toBe(1);
    expect(b.fossilUnits).toBe(1);
    const units = b.locations[0].units;
    expect(units.find((u) => u.prodPlanSeq === 1)?.fossil).toBe(false);
    expect(units.find((u) => u.prodPlanSeq === 2)?.fossil).toBe(true);
  });

  it('미매핑 집계: procLocSeq null 또는 위치 목록 밖이면 unmappedUnits로만 계수', () => {
    const b = buildBoard(
      LOCS,
      [unit({ prodPlanSeq: 1, procLocSeq: null }), unit({ prodPlanSeq: 2, procLocSeq: 999 })],
      false,
    );
    expect(b.unmappedUnits).toBe(2);
    expect(b.liveUnits).toBe(0);
    expect(b.locations[0].units).toHaveLength(0);
  });

  it('AT 로트: useLotNo=true면 serialNo 자리에 prodPlanNo', () => {
    const b = buildBoard(LOCS, [unit({})], true);
    expect(b.locations[0].units[0].serialNo).toBe('AT202607010001');
  });

  it('음수 staleDays는 0으로 클램프(미래일 방어)', () => {
    const b = buildBoard(LOCS, [unit({ staleDays: -1 })], false);
    expect(b.locations[0].units[0].staleDays).toBe(0);
    expect(b.locations[0].units[0].fossil).toBe(false);
  });

  it('입력 순서 보존(SQL staleDays DESC 정렬 유지)', () => {
    const b = buildBoard(
      LOCS,
      [unit({ prodPlanSeq: 1, staleDays: 36 }), unit({ prodPlanSeq: 2, staleDays: 7 })],
      false,
    );
    expect(b.locations[0].units.map((u) => u.prodPlanSeq)).toEqual([1, 2]);
  });
});
