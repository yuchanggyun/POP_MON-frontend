import { SvcProcessInquiryTcRepository } from './process-inquiry-tc.repository';

function mockRequest(recordset: unknown[] = []) {
  return {
    input: jest.fn().mockReturnThis(),
    query: jest.fn().mockResolvedValue({ recordset }),
  };
}

function mockMssql(recordset: unknown[] = []) {
  const request = mockRequest(recordset);
  const mssql = { request: jest.fn(() => request), getPool: jest.fn() };
  return { mssql, request };
}

function inputByName(request: ReturnType<typeof mockRequest>) {
  const calls = (request.input as jest.Mock).mock.calls as [string, unknown, unknown][];
  return Object.fromEntries(calls.map(([name, , value]) => [name, value]));
}

describe('SvcProcessInquiryTcRepository (F2 무필터 가드)', () => {
  it('query: 검색조건이 전혀 없으면 ProcDate/ProcDateTo를 최근 90일로 강제', async () => {
    const { mssql, request } = mockMssql([]);
    const repo = new SvcProcessInquiryTcRepository(mssql as never);

    await repo.query({});

    const byName = inputByName(request);
    expect(byName.ProcDate).toMatch(/^\d{8}$/);
    expect(byName.ProcDateTo).toMatch(/^\d{8}$/);
    expect(byName.ProcDate).not.toBe('19990101');
    expect(byName.ProcDateTo).not.toBe('99991231');
  });

  it('query: recvNo 등 검색조건이 있으면 ProcDate를 원 SP 기본값(19990101~99991231)으로 둔다', async () => {
    const { mssql, request } = mockMssql([]);
    const repo = new SvcProcessInquiryTcRepository(mssql as never);

    await repo.query({ recvNo: 'AS2026' });

    const byName = inputByName(request);
    expect(byName.ProcDate).toBe('19990101');
    expect(byName.ProcDateTo).toBe('99991231');
  });

  it('query: procDateFrom을 명시하면 그 값을 그대로 사용(가드 미개입)', async () => {
    const { mssql, request } = mockMssql([]);
    const repo = new SvcProcessInquiryTcRepository(mssql as never);

    await repo.query({ procDateFrom: '2026-07-01', procDateTo: '2026-07-23' });

    const byName = inputByName(request);
    expect(byName.ProcDate).toBe('20260701');
    expect(byName.ProcDateTo).toBe('20260723');
  });
});
