import { describe, it, expect } from 'vitest';
import { MENU_GROUPS } from './menu';

describe('MENU_GROUPS', () => {
  it('총 링크 70개', () => {
    const total = MENU_GROUPS.reduce((n, g) => n + g.links.length, 0);
    // 50 + PD 15 + 공정실적등록 라인 전용 5. PD 는 16화면을 구현했지만 2003393 은 정본이 ERP 웹(:3000)이라 메뉴에서 뺐다.
    expect(total).toBe(70);
  });
  it('공정실적등록 라인 전용 5링크가 POP 실적·발주에 있다', () => {
    const g = MENU_GROUPS.find((x) => x.fn === 'POP 실적·발주');
    const paths = g?.links.map((l) => l.path) ?? [];
    for (const k of ['fe', 'cp-assy', 'cp-fab', 'rd', 'at']) expect(paths).toContain(`/pop/work-entry/${k}`);
  });

  /* 중복 구현 정리(2026-07-29) 고정 — 다시 추가되면 두 앱이 같은 SP 를 각자 부르는 상태로 되돌아간다. */
  it('2003393 설계BOM조회는 PD 메뉴에 없다 (정본은 ERP 웹 /ebom-summary)', () => {
    const paths = MENU_GROUPS.flatMap((g) => g.links.map((l) => l.path));
    expect(paths).not.toContain('/pd/bom/summarized-ebom');
  });
  it('그룹 18개, 순서 고정', () => {
    expect(MENU_GROUPS.map((g) => g.fn)).toEqual([
      'HED 종합 모니터링', 'HED 4K 사이니지', '종합·현장 대시보드', 'AT 사업부 모니터링',
      'CP 사업부 모니터링', 'FE 사업부 모니터링', '공정별 작업대기', 'POP 생산분석',
      'POP 실적·발주', 'POP 공정흐름', 'POP 계획·공수 조회', '자재출고',
      'POP 기초정보(메타 CRUD)', '품목 카테고리',
      'PD 기초정보(원본)', 'PD BOM 조회', 'PD 라우팅 조회',
      '관리자',
    ]);
  });
  it('모든 path는 /로 시작', () => {
    for (const g of MENU_GROUPS) for (const l of g.links) expect(l.path.startsWith('/')).toBe(true);
  });
  it('첫 링크 = FE 사업부 종합 /monit/hed/fe', () => {
    expect(MENU_GROUPS[0].links[0]).toEqual({ label: 'FE 사업부 종합', path: '/monit/hed/fe' });
  });

  /* ── 구조 불변식 — 개수 고정만으로는 못 잡는 회귀를 잡는다 ──────────────
     개수 단언은 메뉴가 늘 때마다 깨지므로(실제로 두 번 깨졌다) 관리 비용만 크고,
     정작 위험한 "경로 중복·빈 그룹"은 못 잡는다. 아래를 함께 둔다. */
  it('경로가 중복되지 않는다 (다른 화면이 같은 라우트를 쓰면 하나가 가려진다)', () => {
    const paths = MENU_GROUPS.flatMap((g) => g.links.map((l) => l.path));
    const dup = paths.filter((p, i) => paths.indexOf(p) !== i);
    expect(dup).toEqual([]);
  });
  it('그룹명이 중복되지 않고 빈 그룹이 없다', () => {
    const fns = MENU_GROUPS.map((g) => g.fn);
    expect(new Set(fns).size).toBe(fns.length);
    for (const g of MENU_GROUPS) expect(g.links.length).toBeGreaterThan(0);
  });
  it('라벨이 비어 있지 않다', () => {
    for (const g of MENU_GROUPS) {
      for (const l of g.links) expect(l.label.trim().length).toBeGreaterThan(0);
    }
  });
  /* PD(제뉴인 원본)와 POP(EVDM 변형)은 이름이 닮았지만 PgmSeq·테이블·SP가 전부 다른
     별개 프로그램이다. 메뉴에서 섞이면 현업이 잘못된 화면을 연다 — 경로 접두어로 고정한다. */
  it('PD 그룹의 경로는 전부 /pd 로, POP 기초정보는 전부 /pop 으로 시작한다', () => {
    for (const g of MENU_GROUPS.filter((x) => x.fn.startsWith('PD '))) {
      for (const l of g.links) expect(l.path.startsWith('/pd')).toBe(true);
    }
    const pop = MENU_GROUPS.find((x) => x.fn === 'POP 기초정보(메타 CRUD)');
    for (const l of pop?.links ?? []) expect(l.path.startsWith('/pop/')).toBe(true);
  });
  it('자재출고 그룹은 2화면을 가진다 (R02)', () => {
    const g = MENU_GROUPS.find((x) => x.fn === '자재출고');
    expect(g?.links.map((l) => l.path)).toEqual([
      '/pop/mm-out-req-item',
      '/pop/mm-out-req-item-status',
    ]);
  });
});
