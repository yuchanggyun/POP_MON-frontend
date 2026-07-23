import * as sql from 'mssql';
import { SvcReceptionRepository } from './reception.repository';

jest.mock('mssql', () => ({
  Int: 'Int',
  NVarChar: jest.fn((n: number) => `NVarChar(${n})`),
  MAX: 'MAX',
}));

function mockRequest(recordset: unknown[] = []) {
  return {
    input: jest.fn().mockReturnThis(),
    execute: jest.fn().mockResolvedValue({ recordset }),
  };
}

function mockMssql(recordset: unknown[] = []) {
  const request = mockRequest(recordset);
  const mssql = { request: jest.fn(() => request), getPool: jest.fn() };
  return { mssql, request };
}

function inputByName(request: ReturnType<typeof mockRequest>) {
  const calls = (request.input as jest.Mock).mock.calls as [
    string,
    unknown,
    unknown,
  ][];
  return Object.fromEntries(calls.map(([name, , value]) => [name, value]));
}

describe('SvcReceptionRepository', () => {
  beforeEach(() => {
    (sql.NVarChar as unknown as jest.Mock).mockClear();
  });

  it('queryMaster: evdm_SSIASCustRecvQuery를 8-파라미터 계약으로 EXEC하고 DataBlock1(RecvSeq)만 채운다', async () => {
    const rows = [{ RecvSeq: 12345, RecvNo: 'SI0001' }];
    const { mssql, request } = mockMssql(rows);
    const repo = new SvcReceptionRepository(mssql as never);

    const result = await repo.queryMaster(12345);

    expect(result).toBe(rows);
    expect(mssql.request).toHaveBeenCalledTimes(1);
    expect((request.execute as jest.Mock).mock.calls[0][0]).toBe(
      'evdm_SSIASCustRecvQuery',
    );

    const byName = inputByName(request);
    expect(byName.PgmSeq).toBe(2000040);
    expect(byName.ServiceSeq).toBe(2000060);
    expect(byName.xmlFlags).toBe(2);
    expect(byName.CompanySeq).toBe(1);

    const xml = byName.xmlDocument as string;
    expect(xml).toBe('<ROOT><DataBlock1><RecvSeq>12345</RecvSeq></DataBlock1></ROOT>');
  });

  it('queryItems: evdm_SSIASCustRecvItemQuery를 DataBlock2(RecvSeq)로 EXEC한다', async () => {
    const rows = [{ SuffName: 'A', RecvSeq: 999 }];
    const { mssql, request } = mockMssql(rows);
    const repo = new SvcReceptionRepository(mssql as never);

    const result = await repo.queryItems(999);

    expect(result).toBe(rows);
    expect((request.execute as jest.Mock).mock.calls[0][0]).toBe(
      'evdm_SSIASCustRecvItemQuery',
    );
    const xml = inputByName(request).xmlDocument as string;
    expect(xml).toBe('<ROOT><DataBlock2><RecvSeq>999</RecvSeq></DataBlock2></ROOT>');
  });

  it('recordset이 undefined면 빈 배열을 반환한다', async () => {
    const request = { input: jest.fn().mockReturnThis(), execute: jest.fn().mockResolvedValue({}) };
    const mssql = { request: jest.fn(() => request), getPool: jest.fn() };
    const repo = new SvcReceptionRepository(mssql as never);

    expect(await repo.queryMaster(1)).toEqual([]);
    expect(await repo.queryItems(1)).toEqual([]);
  });
});
