import { BadRequestException } from '@nestjs/common';
import {
  assertUnambiguousParent,
  runMasterDetailSave,
} from './master-detail-save';
import type { WriteChainRunner } from './meta-crud.pipeline';
import { MetaCrudRegistry } from './meta-crud.types';

const MESSAGES = {
  aWithSelected: 'A+선택',
  multipleA: 'A 다수',
  aWithDelete: 'A+D',
};

const REG: MetaCrudRegistry = {
  screenKey: 'x',
  pgmSeq: 1,
  defaultServiceSeq: 1,
  queries: {},
  chains: {
    saveMaster: [{ sp: 'mCheck', input: 'original' }],
    saveItem: [{ sp: 'iCheck', input: 'original' }],
  },
  chainDataBlocks: { saveMaster: 'DataBlock1', saveItem: 'DataBlock2' },
  chainPipeline: [
    {
      key: 'saveMaster',
      source: 'master',
      exportKey: { field: 'PSeq', scope: 'scalar' },
    },
    {
      key: 'saveItem',
      source: 'detail',
      injectKeys: [{ field: 'PSeq', from: 'saveMaster', type: 'int' }],
    },
  ],
  writeGateEnvKey: 'X',
};

/** execWriteChain 호출을 기록하는 스텁 러너. */
function stubRunner(): WriteChainRunner & {
  calls: { key: string; rows: Record<string, unknown>[] }[];
} {
  const calls: { key: string; rows: Record<string, unknown>[] }[] = [];
  return {
    calls,
    execWriteChain: jest.fn(
      async (_reg, key: string, rows: readonly Record<string, unknown>[]) => {
        calls.push({ key, rows: rows as Record<string, unknown>[] });
        return { ok: true, rows: rows as Record<string, unknown>[] };
      },
    ),
  } as unknown as WriteChainRunner & {
    calls: { key: string; rows: Record<string, unknown>[] }[];
  };
}

describe('assertUnambiguousParent', () => {
  it('디테일 0행이면 어떤 조합도 통과(부모 특정 불요)', () => {
    expect(() =>
      assertUnambiguousParent({
        master: [{ WorkingTag: 'A' }, { WorkingTag: 'A' }],
        detailCount: 0,
        selectedParentSeq: 5,
        messages: MESSAGES,
      }),
    ).not.toThrow();
  });

  it('기존 부모 선택 + 신규(A) 동시 → aWithSelected 거부', () => {
    expect(() =>
      assertUnambiguousParent({
        master: [{ WorkingTag: 'A' }],
        detailCount: 1,
        selectedParentSeq: 5,
        messages: MESSAGES,
      }),
    ).toThrow(new BadRequestException('A+선택'));
  });

  it('신규(A) 2개 → multipleA 거부', () => {
    expect(() =>
      assertUnambiguousParent({
        master: [{ WorkingTag: 'A' }, { WorkingTag: 'A' }],
        detailCount: 1,
        selectedParentSeq: 0,
        messages: MESSAGES,
      }),
    ).toThrow(new BadRequestException('A 다수'));
  });

  it('신규(A)+삭제(D) 혼재 → aWithDelete 거부', () => {
    expect(() =>
      assertUnambiguousParent({
        master: [{ WorkingTag: 'A' }, { WorkingTag: 'D' }],
        detailCount: 1,
        selectedParentSeq: 0,
        messages: MESSAGES,
      }),
    ).toThrow(new BadRequestException('A+D'));
  });

  it('deleteWithDetail 미지정(화면3)이면 D+디테일 통과', () => {
    expect(() =>
      assertUnambiguousParent({
        master: [{ WorkingTag: 'D' }],
        detailCount: 1,
        selectedParentSeq: 5,
        messages: MESSAGES,
      }),
    ).not.toThrow();
  });

  it('deleteWithDetail 지정(화면4/5)이면 D+디테일 거부', () => {
    expect(() =>
      assertUnambiguousParent({
        master: [{ WorkingTag: 'D' }],
        detailCount: 1,
        selectedParentSeq: 5,
        messages: { ...MESSAGES, deleteWithDetail: 'D+디테일' },
      }),
    ).toThrow(new BadRequestException('D+디테일'));
  });
});

describe('runMasterDetailSave', () => {
  it('selectedParentSeq>0이면 부모키를 시드해 디테일에 주입(마스터 채번 없이)', async () => {
    const runner = stubRunner();
    const res = await runMasterDetailSave({
      executor: runner,
      reg: REG,
      master: [],
      detail: [{ WorkingTag: 'U', Serl: 3 }],
      selectedParentSeq: 77,
      parentKeyField: 'PSeq',
      userSeq: 603,
    });
    expect(res.ok).toBe(true);
    expect(runner.calls).toHaveLength(1);
    expect(runner.calls[0].key).toBe('saveItem');
    expect(runner.calls[0].rows[0].PSeq).toBe(77);
  });

  it('마스터 A 채번키를 export → 디테일에 int 주입', async () => {
    const runner = stubRunner();
    await runMasterDetailSave({
      executor: runner,
      reg: REG,
      master: [{ WorkingTag: 'A', PSeq: 900 }],
      detail: [{ WorkingTag: 'A' }],
      selectedParentSeq: 0,
      parentKeyField: 'PSeq',
      userSeq: 603,
    });
    expect(runner.calls.map((c) => c.key)).toEqual(['saveMaster', 'saveItem']);
    expect(runner.calls[1].rows[0].PSeq).toBe(900);
  });
});
