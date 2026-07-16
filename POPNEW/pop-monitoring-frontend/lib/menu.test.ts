import { describe, it, expect } from 'vitest';
import { MENU_GROUPS } from './menu';

describe('MENU_GROUPS', () => {
  it('총 링크 41개', () => {
    const total = MENU_GROUPS.reduce((n, g) => n + g.links.length, 0);
    expect(total).toBe(41);
  });
  it('그룹 13개, 순서 고정', () => {
    expect(MENU_GROUPS.map((g) => g.fn)).toEqual([
      'HED 종합 모니터링', 'HED 4K 사이니지', '종합·현장 대시보드', 'AT 사업부 모니터링',
      'CP 사업부 모니터링', 'FE 사업부 모니터링', '공정별 작업대기', 'POP 생산분석',
      'POP 실적·발주', 'POP 공정흐름', 'POP 기초정보(메타 CRUD)', '품목 카테고리', '관리자',
    ]);
  });
  it('모든 path는 /로 시작', () => {
    for (const g of MENU_GROUPS) for (const l of g.links) expect(l.path.startsWith('/')).toBe(true);
  });
  it('첫 링크 = FE 사업부 종합 /monit/hed/fe', () => {
    expect(MENU_GROUPS[0].links[0]).toEqual({ label: 'FE 사업부 종합', path: '/monit/hed/fe' });
  });
});
