import * as sql from 'mssql';
import { MetaCrudExecutor } from './meta-crud.executor';
import { MetaCrudRegistry } from './meta-crud.types';

jest.mock('mssql', () => ({
  Transaction: jest.fn(),
  Request: jest.fn(),
  NVarChar: jest.fn(() => 'NVarChar'),
  Int: 'Int',
  MAX: 'MAX',
}));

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

  it('execQuery: def.dataBlock 우선 (없으면 reg.dataBlock)', async () => {
    const mssql = mockMssql();
    const executor = new MetaCrudExecutor(mssql as never);
    const reg = { screenKey: 't', pgmSeq: 1, defaultServiceSeq: 1, writeGateEnvKey: 'X',
      dataBlock: 'DataBlock2',
      queries: { m: { sp: 'SpM', dataBlock: 'DataBlock1' }, d: { sp: 'SpD' } }, chains: {} } as never;
    await executor.execQuery(reg, 'm', { A: 1 });
    await executor.execQuery(reg, 'd', { A: 1 });
    const xmls = mssql._request.input.mock.calls.filter((c: unknown[]) => c[0] === 'xmlDocument').map((c: unknown[]) => c[2]);
    expect(xmls[0]).toContain('<DataBlock1>');  // def override
    expect(xmls[1]).toContain('<DataBlock2>');  // reg fallback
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

describe('MetaCrudExecutor.execWriteChain 후속생략(subsequent-step skip)', () => {
  const CHAIN_REG: MetaCrudRegistry = {
    screenKey: 'test', pgmSeq: 9999, defaultServiceSeq: 1111, writeGateEnvKey: 'X',
    queries: {},
    chains: { save: [{ sp: 'S1', input: 'original' }, { sp: 'S2', input: 'previous' }] },
  };

  function setupTx(recordsBySp: Record<string, Record<string, unknown>[]>) {
    const tx = {
      begin: jest.fn().mockResolvedValue(undefined),
      commit: jest.fn().mockResolvedValue(undefined),
      rollback: jest.fn().mockResolvedValue(undefined),
    };
    (sql.Transaction as unknown as jest.Mock).mockImplementation(() => tx);
    const requests: Array<{ input: jest.Mock; execute: jest.Mock }> = [];
    (sql.Request as unknown as jest.Mock).mockImplementation(() => {
      const r = {
        input: jest.fn().mockReturnThis(),
        execute: jest.fn((spName: string) =>
          Promise.resolve({ recordset: recordsBySp[spName] ?? [] }),
        ),
      };
      requests.push(r);
      return r;
    });
    return { tx, requests };
  }

  function mockMssqlForChain() {
    return { request: jest.fn(), getPool: jest.fn().mockReturnValue({}) };
  }

  beforeEach(() => {
    (sql.Transaction as unknown as jest.Mock).mockReset();
    (sql.Request as unknown as jest.Mock).mockReset();
  });

  it('상류 0행 출력 → 하류 previous 단계 미실행 + commit + ok', async () => {
    const { tx, requests } = setupTx({ S1: [] });
    const executor = new MetaCrudExecutor(mockMssqlForChain() as never);
    const res = await executor.execWriteChain(
      CHAIN_REG, 'save', [{ WorkingTag: 'A' }], 603,
    );
    // S2는 Request 생성조차 되지 않아야 한다(후속생략 break가 execute 전에 발화)
    expect(requests).toHaveLength(1);
    expect(requests[0].execute).toHaveBeenCalledWith('S1');
    expect(tx.commit).toHaveBeenCalledTimes(1);
    expect(tx.rollback).not.toHaveBeenCalled();
    expect(res).toEqual({ ok: true, rows: [] });
  });

  it('상류 N행 출력 → 하류 previous 단계 실행(직전출력 봉투 반영) + commit + ok', async () => {
    const { tx, requests } = setupTx({ S1: [{ Status: 0, X: 1 }], S2: [{ Status: 0 }] });
    const executor = new MetaCrudExecutor(mockMssqlForChain() as never);
    const res = await executor.execWriteChain(
      CHAIN_REG, 'save', [{ WorkingTag: 'A' }], 603,
    );
    expect(requests).toHaveLength(2);
    expect(requests[1].execute).toHaveBeenCalledWith('S2');
    // S2 입력 xmlDocument 봉투가 S1 출력(X=1)을 반영해야 한다
    const s2Xml = requests[1].input.mock.calls.find(
      (c: unknown[]) => c[0] === 'xmlDocument',
    )?.[2];
    expect(s2Xml).toContain('<X>1</X>');
    expect(tx.commit).toHaveBeenCalledTimes(1);
    expect(res.ok).toBe(true);
  });

  it('execWriteChain: chainDataBlocks[chainKey] 사용', async () => {
    const { requests } = setupTx({});
    const executor = new MetaCrudExecutor(mockMssqlForChain() as never);
    const reg = { screenKey: 't', pgmSeq: 1, defaultServiceSeq: 1, writeGateEnvKey: 'X',
      chainDataBlocks: { saveDetail: 'DataBlock2' },
      queries: {}, chains: { saveDetail: [{ sp: 'SpC', input: 'original' }] } } as never;
    await executor.execWriteChain(reg, 'saveDetail', [{ WorkingTag: 'A' }], 603);
    const xml = requests[0].input.mock.calls.find(
      (c: unknown[]) => c[0] === 'xmlDocument',
    )?.[2];
    expect(xml).toContain('<DataBlock2>');
  });
});
