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

  it('검색조건 없이 호출해도 repo에 빈 params가 그대로 전달된다', async () => {
    const repo = stubRepo([]);
    const service = new SvcPartsUsageService(repo);

    const result = await service.list({});

    expect(repo.query).toHaveBeenCalledWith({});
    expect(result).toEqual({ total: 0, rows: [] });
  });
});
