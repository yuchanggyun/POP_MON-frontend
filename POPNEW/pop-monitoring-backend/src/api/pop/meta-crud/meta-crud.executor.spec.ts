import { MetaCrudExecutor } from './meta-crud.executor';
import { MetaCrudRegistry } from './meta-crud.types';

const REG: MetaCrudRegistry = {
  screenKey: 'test', pgmSeq: 9999, defaultServiceSeq: 1111, writeGateEnvKey: 'X',
  queries: { list: { sp: 'SpQuery' } },
  chains: { save: [{ sp: 'SpCheck', input: 'original' }, { sp: 'SpSave', input: 'previous' }] },
};

function mockMssql() {
  const request = {
    input: jest.fn().mockReturnThis(),
    execute: jest.fn().mockResolvedValue({ recordset: [], recordsets: [[]] }),
  };
  return {
    request: jest.fn().mockReturnValue(request),
    getPool: jest.fn(),
    _request: request,
  };
}

describe('MetaCrudExecutor.execQuery', () => {
  it('미등록 조회 키 거부', async () => {
    const executor = new MetaCrudExecutor(mockMssql() as never);
    await expect(executor.execQuery(REG, 'nope', {})).rejects.toThrow('미등록 조회');
  });

  it('표준 8파라미터 바인딩 (xmlFlags=2, WorkingTag=Q, CompanySeq=1, PgmSeq=화면)', async () => {
    const mssql = mockMssql();
    const executor = new MetaCrudExecutor(mssql as never);
    await executor.execQuery(REG, 'list', { A: 1 }, 603);
    const names = mssql._request.input.mock.calls.map((c: unknown[]) => c[0]);
    expect(names).toEqual([
      'xmlDocument', 'xmlFlags', 'ServiceSeq', 'WorkingTag',
      'CompanySeq', 'LanguageSeq', 'UserSeq', 'PgmSeq',
    ]);
    const byName = Object.fromEntries(
      mssql._request.input.mock.calls.map((c: unknown[]) => [c[0], c[2]]),
    );
    expect(byName.xmlFlags).toBe(2);
    expect(byName.WorkingTag).toBe('Q');
    expect(byName.CompanySeq).toBe(1);
    expect(byName.UserSeq).toBe(603);
    expect(byName.PgmSeq).toBe(9999);
    expect(byName.ServiceSeq).toBe(1111);
    expect(mssql._request.execute).toHaveBeenCalledWith('SpQuery');
  });
});

describe('MetaCrudExecutor.execWriteChain', () => {
  it('미등록 체인 키 거부 (트랜잭션 시작 전)', async () => {
    const mssql = mockMssql();
    const executor = new MetaCrudExecutor(mssql as never);
    await expect(
      executor.execWriteChain(REG, 'nope', [{ WorkingTag: 'A' }], 603),
    ).rejects.toThrow('미등록 체인');
    expect(mssql.getPool).not.toHaveBeenCalled();
  });
});
