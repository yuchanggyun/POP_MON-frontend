import { describe, it, expect } from 'vitest';
import { SVC_MENU } from './index';

describe('SVC_MENU', () => {
  it('12개 화면, route 유일', () => {
    expect(SVC_MENU).toHaveLength(12);
    expect(new Set(SVC_MENU.map((m) => m.route)).size).toBe(12);
  });
  it('모든 pgmSeq는 양수', () => {
    expect(SVC_MENU.every((m) => m.pgmSeq > 0)).toBe(true);
  });
});
