import { SvcPartsUsageService } from './parts-usage.service';
import { SvcPartsUsageRepository } from './parts-usage.repository';

const stubRepo = (rows: Record<string, unknown>[]): SvcPartsUsageRepository =>
  ({ query: jest.fn().mockResolvedValue(rows) }) as unknown as SvcPartsUsageRepository;

describe('SvcPartsUsageService', () => {
  it('repo 조회 결과를 {total, rows}로 감싼다', async () => {
    const rows = [
      { QryType: 1, RecvNo: 'AS2600001', ItemNo: 'ABC-001', Qty: 2 },
      { QryType: 2, RecvNo: 'AS2600002', ItemNo: 'DEF-002', Qty: 1 },
    ];
    const service = new SvcPartsUsageService(stubRepo(rows));

    const result = await service.list({ recvDateFr: '20260101', recvDateTo: '20260131' });

    expect(result.total).toBe(2);
    expect(result.rows).toEqual(rows);
  });

  it('검색조건이 전혀 없으면 접수일(RecvDate)을 최근 90일로 강제해 repo에 전달한다 (P2 무필터 가드)', async () => {
    const repo = stubRepo([]);
    const service = new SvcPartsUsageService(repo);

    const result = await service.list({});

    expect(repo.query).toHaveBeenCalledTimes(1);
    const forwarded = (repo.query as jest.Mock).mock.calls[0][0] as Record<string, string>;
    expect(Object.keys(forwarded).sort()).toEqual(['recvDateFr', 'recvDateTo']);
    expect(forwarded.recvDateFr).toMatch(/^\d{8}$/);
    expect(forwarded.recvDateTo).toMatch(/^\d{8}$/);
    expect(forwarded.recvDateFr <= forwarded.recvDateTo).toBe(true);
    expect(result).toEqual({ total: 0, rows: [] });
  });

  it('검색조건(예: itemNo)이 하나라도 있으면 무필터 가드 없이 params가 그대로 전달된다', async () => {
    const repo = stubRepo([]);
    const service = new SvcPartsUsageService(repo);

    await service.list({ itemNo: 'ABC-001' });

    expect(repo.query).toHaveBeenCalledWith({ itemNo: 'ABC-001' });
  });

  it('recvDateFr/recvDateTo를 이미 보냈으면 무필터 가드가 재정의하지 않는다', async () => {
    const repo = stubRepo([]);
    const service = new SvcPartsUsageService(repo);

    const params = { recvDateFr: '20260101', recvDateTo: '20260131' };
    await service.list(params);

    expect(repo.query).toHaveBeenCalledWith(params);
  });
});
