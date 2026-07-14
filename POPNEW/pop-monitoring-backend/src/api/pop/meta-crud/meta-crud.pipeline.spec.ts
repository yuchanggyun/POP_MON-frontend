import { runPipeline } from './meta-crud.pipeline';
import { PipelineChain } from './meta-crud.types';

function fakeExecutor(
  outputs: Record<string, { ok: boolean; rows: Record<string, unknown>[] }>,
) {
  const calls: { chainKey: string; rows: Record<string, unknown>[] }[] = [];
  const executor = {
    execWriteChain: jest.fn(
      async (_reg, chainKey: string, rows: Record<string, unknown>[]) => {
        calls.push({ chainKey, rows: rows.map((r) => ({ ...r })) });
        return outputs[chainKey] ?? { ok: true, rows };
      },
    ),
  };
  return { executor, calls };
}

const PIPE: PipelineChain[] = [
  {
    key: 'saveMaster',
    source: 'master',
    dataBlock: 'DataBlock1',
    exportKey: { field: 'ProcTypeSeq', scope: 'scalar' },
  },
  {
    key: 'saveItem',
    source: 'detail',
    dataBlock: 'DataBlock2',
    injectKeys: [{ field: 'ProcTypeSeq', from: 'saveMaster', type: 'int' }],
    exportRows: true,
  },
  {
    key: 'saveSub',
    source: {
      fromChainOutput: 'saveItem',
      project: ['ProcTypeSeq', 'Serl', 'BizUnit', 'WC', 'TimeUnit', 'StdWorkTime'],
    },
    dataBlock: 'DataBlock2',
  },
];
const reg = { screenKey: 'procType', chainPipeline: PIPE } as never;

describe('runPipeline', () => {
  it('injectKeys: 마스터 채번 ProcTypeSeq를 Item 전 행에 int 스탬프', async () => {
    const { executor, calls } = fakeExecutor({
      saveMaster: { ok: true, rows: [{ WorkingTag: 'A', ProcTypeSeq: 777, Status: 0 }] },
      saveItem: {
        ok: true,
        rows: [{ ProcTypeSeq: 777, Serl: 5, BizUnit: 3, WC: 1, TimeUnit: 6050, StdWorkTime: 1 }],
      },
    });
    await runPipeline(
      executor as never,
      reg,
      {
        master: [{ WorkingTag: 'A', ProcTypeSeq: 0, ProcTypeName: 'x' }],
        detail: [{ WorkingTag: 'A', ProcNo: 1, BizUnit: 3, TimeUnit: 6050 }],
      },
      603,
    );
    const itemCall = calls.find((c) => c.chainKey === 'saveItem')!;
    expect(itemCall.rows[0].ProcTypeSeq).toBe(777);
    expect(typeof itemCall.rows[0].ProcTypeSeq).toBe('number');
  });

  it('fromChainOutput 투영: saveItem 출력행을 project 컬럼만 뽑아 Sub 페이로드로', async () => {
    const { executor, calls } = fakeExecutor({
      saveMaster: { ok: true, rows: [{ WorkingTag: 'A', ProcTypeSeq: 777, Status: 0 }] },
      saveItem: {
        ok: true,
        rows: [
          {
            ProcTypeSeq: 777,
            Serl: 5,
            BizUnit: 3,
            WC: 1,
            TimeUnit: 6050,
            StdWorkTime: 1,
            ProcName: '조립(잉여)',
          },
        ],
      },
    });
    await runPipeline(
      executor as never,
      reg,
      { master: [{ WorkingTag: 'A', ProcTypeSeq: 0 }], detail: [{ WorkingTag: 'A' }] },
      603,
    );
    const subCall = calls.find((c) => c.chainKey === 'saveSub')!;
    expect(subCall.rows[0]).toEqual({
      ProcTypeSeq: 777,
      Serl: 5,
      BizUnit: 3,
      WC: 1,
      TimeUnit: 6050,
      StdWorkTime: 1,
    });
    expect(subCall.rows[0]).not.toHaveProperty('ProcName'); // project 밖 컬럼 제외
  });

  it('exportRows 캡처 + 순서(master→item→sub)', async () => {
    const { executor, calls } = fakeExecutor({
      saveMaster: { ok: true, rows: [{ WorkingTag: 'A', ProcTypeSeq: 777 }] },
      saveItem: { ok: true, rows: [{ ProcTypeSeq: 777, Serl: 5 }] },
    });
    const out = await runPipeline(
      executor as never,
      reg,
      { master: [{ WorkingTag: 'A', ProcTypeSeq: 0 }], detail: [{ WorkingTag: 'A' }] },
      603,
    );
    expect(calls.map((c) => c.chainKey)).toEqual(['saveMaster', 'saveItem', 'saveSub']);
    expect(out.ok).toBe(true);
  });

  it('중간 체인 실패 시 이후 체인 미실행', async () => {
    const { executor, calls } = fakeExecutor({
      saveMaster: { ok: true, rows: [{ WorkingTag: 'A', ProcTypeSeq: 777 }] },
      saveItem: { ok: false, rows: [{ Status: -1, Result: 'MAX(ProcNo)행 IsLastProc 필수' }] },
    });
    const out = await runPipeline(
      executor as never,
      reg,
      { master: [{ WorkingTag: 'A', ProcTypeSeq: 0 }], detail: [{ WorkingTag: 'A' }] },
      603,
    );
    expect(out.ok).toBe(false);
    expect(calls.map((c) => c.chainKey)).toEqual(['saveMaster', 'saveItem']); // saveSub 미도달
  });

  it('행 없음 스킵: source 0행이면 그 체인 미실행', async () => {
    const { executor, calls } = fakeExecutor({
      saveMaster: { ok: true, rows: [{ WorkingTag: 'A', ProcTypeSeq: 777 }] },
      saveItem: { ok: true, rows: [] }, // 출력 0행 → saveSub source 투영도 0행
    });
    const out = await runPipeline(
      executor as never,
      reg,
      { master: [{ WorkingTag: 'A', ProcTypeSeq: 0 }], detail: [{ WorkingTag: 'A' }] },
      603,
    );
    expect(calls.map((c) => c.chainKey)).toEqual(['saveMaster', 'saveItem']); // saveSub 스킵
    expect(out.ok).toBe(true);
    expect(out.results.saveSub).toBeUndefined();
  });
});
