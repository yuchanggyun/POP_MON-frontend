import { describe, it, expect } from 'vitest';
import { NO_STEP, ZONE_COLUMNS_BY_FAMILY, stepLabel, stepNoFor } from './statusRows';

describe('현황표 행 규칙 — family 별', () => {
  it('붐: 1~6 은 단, 7↑·null 은 검사', () => {
    expect(stepNoFor('boom', 3)).toBe(3);
    expect(stepNoFor('boom', 7)).toBe(NO_STEP);
    expect(stepNoFor('boom', null)).toBe(NO_STEP);
    expect(stepLabel('boom', 3)).toBe('3단');
  });
  it('🔴 프레임: 1 은 호기 행, 2(검사)는 검사 행 — 붐 규칙을 쓰면 2단으로 오표시된다', () => {
    expect(stepNoFor('frame', 1)).toBe(1);
    expect(stepNoFor('frame', 2)).toBe(NO_STEP);
    expect(stepLabel('frame', 1)).toBe('호기');
    expect(stepLabel('frame', NO_STEP)).toBe('검사');
  });
  it('열 순서는 흐름 순이고 family 간에 겹치지 않는다', () => {
    expect(ZONE_COLUMNS_BY_FAMILY.boom).toEqual([104, 105, 97, 98, 99, 100, 101, 102, 103]);
    expect(ZONE_COLUMNS_BY_FAMILY.frame).toEqual([106, 107, 108, 109, 110, 111, 112, 113]);
    expect(ZONE_COLUMNS_BY_FAMILY.boom.filter((z) => ZONE_COLUMNS_BY_FAMILY.frame.includes(z))).toEqual([]);
  });
});
