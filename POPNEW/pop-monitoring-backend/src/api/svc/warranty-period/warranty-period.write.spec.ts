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
      { mode: 'update', assureSeq: 1, assureDateFr: '20260101', assureDateTo: '20261231' } as any,
      { rollbackOnly: true },
    );
    expect(execSp).toHaveBeenCalledTimes(2);
    expect(execSp.mock.calls[0][1]).toBe('evdm_SSIASAssureCheck');
    expect(execSp.mock.calls[1][1]).toBe('evdm_SSIASAssureSave');
    expect(seq).toEqual(['rollback']);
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
