import { BadRequestException } from '@nestjs/common';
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
    exportKey: { field: 'ProcTypeSeq', scope: 'scalar' },
  },
  {
    key: 'saveItem',
    source: 'detail',
    injectKeys: [{ field: 'ProcTypeSeq', from: 'saveMaster', type: 'int' }],
    exportRows: true,
  },
  {
    key: 'saveSub',
    source: {
      fromChainOutput: 'saveItem',
      project: [
        'ProcTypeSeq',
        'Serl',
        'BizUnit',
        'WC',
        'TimeUnit',
        'StdWorkTime',
      ],
    },
  },
];
const reg = { screenKey: 'procType', chainPipeline: PIPE } as never;

describe('runPipeline', () => {
  it('injectKeys: 마스터 채번 ProcTypeSeq를 Item 전 행에 int 스탬프', async () => {
    const { executor, calls } = fakeExecutor({
      saveMaster: {
        ok: true,
        rows: [{ WorkingTag: 'A', ProcTypeSeq: 777, Status: 0 }],
      },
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
          },
        ],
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
      saveMaster: {
        ok: true,
        rows: [{ WorkingTag: 'A', ProcTypeSeq: 777, Status: 0 }],
      },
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
      {
        master: [{ WorkingTag: 'A', ProcTypeSeq: 0 }],
        detail: [{ WorkingTag: 'A' }],
      },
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
      {
        master: [{ WorkingTag: 'A', ProcTypeSeq: 0 }],
        detail: [{ WorkingTag: 'A' }],
      },
      603,
    );
    expect(calls.map((c) => c.chainKey)).toEqual([
      'saveMaster',
      'saveItem',
      'saveSub',
    ]);
    expect(out.ok).toBe(true);
  });

  it('중간 체인 실패 시 이후 체인 미실행', async () => {
    const { executor, calls } = fakeExecutor({
      saveMaster: { ok: true, rows: [{ WorkingTag: 'A', ProcTypeSeq: 777 }] },
      saveItem: {
        ok: false,
        rows: [{ Status: -1, Result: 'MAX(ProcNo)행 IsLastProc 필수' }],
      },
    });
    const out = await runPipeline(
      executor as never,
      reg,
      {
        master: [{ WorkingTag: 'A', ProcTypeSeq: 0 }],
        detail: [{ WorkingTag: 'A' }],
      },
      603,
    );
    expect(out.ok).toBe(false);
    expect(calls.map((c) => c.chainKey)).toEqual(['saveMaster', 'saveItem']); // saveSub 미도달
  });

  // ── 혼합 저장 차단 선검사 (ARCH-01 B안) ───────────────────────────────────
  // execWriteChain에만 가드가 있으면 "마스터 커밋 → 디테일 400"으로 원자성이 깨진다.
  // 파이프라인은 첫 체인을 돌리기 전에 원본 페이로드 전부를 검사해야 한다.
  it('마스터 혼합(A+U) → 400, 체인 0개 실행', async () => {
    const { executor, calls } = fakeExecutor({});
    await expect(
      runPipeline(
        executor as never,
        reg,
        {
          master: [
            { WorkingTag: 'U', ProcTypeSeq: 5 },
            { WorkingTag: 'A', ProcTypeSeq: 0 },
          ],
          detail: [],
        },
        603,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(calls).toHaveLength(0);
  });

  it('디테일 혼합(A+U) → 400, 마스터 체인조차 실행되지 않는다(원자성)', async () => {
    const { executor, calls } = fakeExecutor({});
    await expect(
      runPipeline(
        executor as never,
        reg,
        {
          master: [{ WorkingTag: 'A', ProcTypeSeq: 0 }], // 마스터는 단일 태그라 그 자체는 합법
          detail: [{ WorkingTag: 'U', Serl: 1 }, { WorkingTag: 'A' }],
        },
        603,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    // ★ 이 단언이 핵심 — 선검사가 없으면 saveMaster가 이미 커밋된 뒤에 400이 난다
    expect(calls).toHaveLength(0);
  });

  it('거부 메시지가 어느 페이로드(master/detail)인지 특정한다', async () => {
    const { executor } = fakeExecutor({});
    await expect(
      runPipeline(
        executor as never,
        reg,
        {
          master: [{ WorkingTag: 'A' }],
          detail: [{ WorkingTag: 'D', Serl: 2 }, { WorkingTag: 'A' }],
        },
        603,
      ),
    ).rejects.toThrow(/ARCH-01.*procType\.detail/);
  });

  it('마스터 U + 디테일 A (그리드가 서로 달라 봉투가 분리됨) → 통과', async () => {
    // 화면3/4/5의 정상 편집 흐름: 마스터 이름만 고치고 디테일에 새 행을 추가한다.
    // 두 그리드는 서로 다른 봉투로 나가므로 각각 단일 태그다 → 막으면 안 된다.
    const { executor, calls } = fakeExecutor({
      saveMaster: { ok: true, rows: [{ WorkingTag: 'U', ProcTypeSeq: 5 }] },
      saveItem: { ok: true, rows: [] },
    });
    const out = await runPipeline(
      executor as never,
      reg,
      {
        master: [{ WorkingTag: 'U', ProcTypeSeq: 5 }],
        detail: [{ WorkingTag: 'A' }, { WorkingTag: 'A' }],
      },
      603,
    );
    expect(out.ok).toBe(true);
    expect(calls.map((c) => c.chainKey)).toEqual(['saveMaster', 'saveItem']);
  });

  it('행 없음 스킵: source 0행이면 그 체인 미실행', async () => {
    const { executor, calls } = fakeExecutor({
      saveMaster: { ok: true, rows: [{ WorkingTag: 'A', ProcTypeSeq: 777 }] },
      saveItem: { ok: true, rows: [] }, // 출력 0행 → saveSub source 투영도 0행
    });
    const out = await runPipeline(
      executor as never,
      reg,
      {
        master: [{ WorkingTag: 'A', ProcTypeSeq: 0 }],
        detail: [{ WorkingTag: 'A' }],
      },
      603,
    );
    expect(calls.map((c) => c.chainKey)).toEqual(['saveMaster', 'saveItem']); // saveSub 스킵
    expect(out.ok).toBe(true);
    expect(out.results.saveSub).toBeUndefined();
  });
});
