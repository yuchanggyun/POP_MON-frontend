import { SvcProcessInquiryTcService } from './process-inquiry-tc.service';
import { SvcProcessInquiryTcRepository } from './process-inquiry-tc.repository';

const repoWith = (rows: Record<string, unknown>[]) =>
  ({
    query: jest.fn().mockResolvedValue(rows),
  }) as unknown as SvcProcessInquiryTcRepository;

describe('SvcProcessInquiryTcService', () => {
  it('조회조건을 그대로 repository.query에 전달한다', async () => {
    const repo = repoWith([]);
    const svc = new SvcProcessInquiryTcService(repo);
    const params = { procNo: 'AS20260701', serialNo: '11' };

    await svc.list(params);

    expect(repo.query).toHaveBeenCalledWith(params);
  });

  it('repository 결과 행을 {total, rows}로 래핑한다', async () => {
    const rows = [
      { ProcSeq: 1, ProcNo: 'AS202607230001', CustName: '거래처A' },
      { ProcSeq: 2, ProcNo: 'AS202607230002', CustName: '거래처B' },
    ];
    const repo = repoWith(rows);
    const svc = new SvcProcessInquiryTcService(repo);

    const result = await svc.list({});

    expect(result.total).toBe(2);
    expect(result.rows).toEqual(rows);
  });

  it('결과가 없으면 total 0의 빈 배열을 반환한다', async () => {
    const repo = repoWith([]);
    const svc = new SvcProcessInquiryTcService(repo);

    const result = await svc.list({ procNo: '존재하지않음' });

    expect(result).toEqual({ total: 0, rows: [] });
  });
});
