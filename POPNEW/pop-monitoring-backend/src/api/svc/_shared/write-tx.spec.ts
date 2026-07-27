import { runInTx } from './write-tx';

describe('runInTx', () => {
  it('정상: begin→fn→commit', async () => {
    const calls: string[] = [];
    const tx: any = {
      begin: async () => calls.push('begin'),
      commit: async () => calls.push('commit'),
      rollback: async () => calls.push('rollback'),
      request: () => ({}),
    };
    const mssql: any = { getPool: () => ({}) };
    const r = await runInTx(mssql, async () => 42, { _mkTx: () => tx } as any);
    expect(r).toBe(42);
    expect(calls).toEqual(['begin', 'commit']);
  });

  it('rollbackOnly: 항상 rollback', async () => {
    const calls: string[] = [];
    const tx: any = {
      begin: async () => calls.push('begin'),
      commit: async () => calls.push('commit'),
      rollback: async () => calls.push('rollback'),
      request: () => ({}),
    };
    await runInTx(
      { getPool: () => ({}) } as any,
      async () => 1,
      { rollbackOnly: true, _mkTx: () => tx } as any,
    );
    expect(calls).toEqual(['begin', 'rollback']);
  });

  it('fn 예외: rollback 후 throw', async () => {
    const calls: string[] = [];
    const tx: any = {
      begin: async () => calls.push('begin'),
      commit: async () => calls.push('commit'),
      rollback: async () => calls.push('rollback'),
      request: () => ({}),
    };
    await expect(
      runInTx(
        { getPool: () => ({}) } as any,
        async () => {
          throw new Error('boom');
        },
        { _mkTx: () => tx } as any,
      ),
    ).rejects.toThrow('boom');
    expect(calls).toEqual(['begin', 'rollback']);
  });
});
