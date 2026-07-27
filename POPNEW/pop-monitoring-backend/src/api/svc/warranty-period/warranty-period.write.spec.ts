import { WarrantyWriteRepository } from './warranty-period.write.repository';

describe('WarrantyWriteRepository.write', () => {
  it('update: Check→Save 순차 EXEC, rollbackOnly 전달', async () => {
    const seq: string[] = [];
    const fakeTx: any = {
      begin: async () => {},
      commit: async () => seq.push('commit'),
      rollback: async () => seq.push('rollback'),
      request: () => ({}),
    };
    const execSp = jest.fn().mockResolvedValue({ recordsets: [[{ Result: '0' }]] });
    const repo = new WarrantyWriteRepository({ getPool: () => ({}) } as any, {
      execSp,
      _mkTx: () => fakeTx,
    });
    await repo.write(
      {
        mode: 'update',
        assureSeq: 1,
        assureDateFr: '20260101',
        assureDateTo: '20261231',
        remark: 'x',
        buyerSellDate: '20260102',
        buyerCustSeq: '40131',
      } as any,
      { rollbackOnly: true },
    );
    expect(execSp).toHaveBeenCalledTimes(2);
    expect(execSp.mock.calls[0][1]).toBe('evdm_SSIASAssureCheck');
    expect(execSp.mock.calls[1][1]).toBe('evdm_SSIASAssureSave');
    expect(seq).toEqual(['rollback']);
  });

  it('update: 5필드 중 하나(buyerCustSeq)라도 undefined(누락)면 즉시 throw, execSp 미호출', async () => {
    const fakeTx: any = {
      begin: async () => {},
      commit: async () => {},
      rollback: async () => {},
      request: () => ({}),
    };
    const execSp = jest.fn().mockResolvedValue({ recordsets: [[{ Result: '0' }]] });
    const repo = new WarrantyWriteRepository({ getPool: () => ({}) } as any, {
      execSp,
      _mkTx: () => fakeTx,
    });

    await expect(
      repo.write(
        {
          mode: 'update',
          assureSeq: 1,
          assureDateFr: '20260101',
          assureDateTo: '20261231',
          remark: 'x',
          buyerSellDate: '20260102',
          // buyerCustSeq 누락(undefined)
        } as any,
        { rollbackOnly: true },
      ),
    ).rejects.toThrow(/전체 필드 필수/);
    expect(execSp).not.toHaveBeenCalled();
  });

  it('update: remark가 빈 문자열("")이면 허용(누락 아님) — execSp 정상 호출', async () => {
    const fakeTx: any = {
      begin: async () => {},
      commit: async () => {},
      rollback: async () => {},
      request: () => ({}),
    };
    const execSp = jest.fn().mockResolvedValue({ recordsets: [[{ Result: '0' }]] });
    const repo = new WarrantyWriteRepository({ getPool: () => ({}) } as any, {
      execSp,
      _mkTx: () => fakeTx,
    });

    await repo.write(
      {
        mode: 'update',
        assureSeq: 1,
        assureDateFr: '20260101',
        assureDateTo: '20261231',
        remark: '',
        buyerSellDate: '',
        buyerCustSeq: '0',
      } as any,
      { rollbackOnly: true },
    );
    expect(execSp).toHaveBeenCalledTimes(2);
  });

  it('delete: 2단 EXEC', async () => {
    const fakeTx: any = {
      begin: async () => {},
      commit: async () => {},
      rollback: async () => {},
      request: () => ({}),
    };
    const execSp = jest.fn().mockResolvedValue({ recordsets: [[{ Result: '0' }]] });
    const repo = new WarrantyWriteRepository({ getPool: () => ({}) } as any, {
      execSp,
      _mkTx: () => fakeTx,
    });
    await repo.write({ mode: 'delete', assureSeq: 5 } as any, { rollbackOnly: true });
    expect(execSp).toHaveBeenCalledTimes(2);
  });
});
