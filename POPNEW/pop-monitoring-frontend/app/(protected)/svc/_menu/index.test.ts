import { describe, it, expect } from 'vitest';
import { SVC_MENU } from './index';

describe('SVC_MENU', () => {
  it('13개 화면, route 유일', () => {
    // P1(2026-08-06): 서비스처리(process, 2000042) 추가로 12→13
    expect(SVC_MENU).toHaveLength(13);
    expect(new Set(SVC_MENU.map((m) => m.route)).size).toBe(13);
  });
  it('모든 pgmSeq는 양수', () => {
    expect(SVC_MENU.every((m) => m.pgmSeq > 0)).toBe(true);
  });
});
