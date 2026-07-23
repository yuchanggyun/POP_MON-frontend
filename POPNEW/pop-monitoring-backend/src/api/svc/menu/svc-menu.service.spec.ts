import { SvcMenuService } from './svc-menu.service';

describe('SvcMenuService', () => {
  it('유저 접근가능 PgmSeq만 필터해 route로 반환', async () => {
    const repo = { findGrantedPgmSeqs: jest.fn().mockResolvedValue([
      { pgmSeq: 111, secu: '1' }, { pgmSeq: 222, secu: '2' },
    ]) } as any;
    const svc = new SvcMenuService(repo);
    const items = await svc.getMenu(10, 1, [
      { route: 'shipment', label: 'x', pgmSeq: 111, write: false },
      { route: 'reception', label: 'y', pgmSeq: 222, write: true },
      { route: 'hidden', label: 'z', pgmSeq: 999, write: false },
    ]);
    expect(items).toEqual([
      { route: 'shipment', pgmSeq: 111, secu: '1' },
      { route: 'reception', pgmSeq: 222, secu: '2' },
    ]);
  });

  it('접근 가능한 PgmSeq 없으면 빈 배열', async () => {
    const repo = { findGrantedPgmSeqs: jest.fn().mockResolvedValue([]) } as any;
    const svc = new SvcMenuService(repo);
    const items = await svc.getMenu(10, 1, [{ route: 'a', label: 'a', pgmSeq: 111, write: false }]);
    expect(items).toEqual([]);
  });
});
