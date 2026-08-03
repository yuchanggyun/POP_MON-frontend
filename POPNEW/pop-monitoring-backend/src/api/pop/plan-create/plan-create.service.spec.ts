import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MetaCrudExecutor } from '../meta-crud/meta-crud.executor';
import { PlanCreateRepository } from './plan-create.repository';
import { PlanCreateService } from './plan-create.service';

type Row = Record<string, unknown>;

function makeExecutor(mockResult: { ok: boolean; rows: Row[] } = { ok: true, rows: [] }) {
  const calls: { key: string; rows: Row[] }[] = [];
  const executor = {
    execQuery: jest.fn(async () => [] as Row[]),
    execWriteChain: jest.fn(async (_reg, key: string, rows: readonly Row[]) => {
      calls.push({ key, rows: rows as Row[] });
      return mockResult;
    }),
  } as unknown as MetaCrudExecutor;
  return { executor, calls };
}
const repo = {} as PlanCreateRepository;
const config = (gate: string | undefined) =>
  ({ get: (k: string) => (k === 'POP_META_PLANCREATE_WRITE_ENABLED' ? gate : '603') }) as unknown as ConfigService;

const A_ROW = {
  WorkingTag: 'A', PoPProcSeq: 0, PoPProcSerl: 0, ProdPlanSeq: 100, TemplateSeq: 5,
  ProcTypeSeq: 7, ProcSeq: 3, ProcName: '용접', ProcLocSeq: 2,
  SrtDate: '20260803', SrtTime: '0800', EndDate: '20260803', EndTime: '1700',
};

describe('PlanCreateService.savePlan', () => {
  it('게이트 미개방이면 403 (실행기 호출 0)', async () => {
    const { executor, calls } = makeExecutor();
    const svc = new PlanCreateService(executor, repo, config(undefined));
    await expect(svc.savePlan({ rows: [A_ROW] })).rejects.toBeInstanceOf(ForbiddenException);
    expect(calls).toHaveLength(0);
  });

  it('게이트 개방 + rows:[] → 실행기 미호출 + ok:true(빈 저장, mintedPoPProcSeq:null)', async () => {
    const { executor, calls } = makeExecutor();
    const svc = new PlanCreateService(executor, repo, config('true'));
    const res = await svc.savePlan({ rows: [] });
    expect(res).toEqual({ ok: true, result: null, mintedPoPProcSeq: null });
    expect(calls).toHaveLength(0);
  });

  it('게이트 개방 + 정상 A rows → execWriteChain(savePlan, …) 호출 + minted 안전 추출(row0가 아닌 행에서도 추출됨)', async () => {
    const { executor, calls } = makeExecutor({ ok: true, rows: [{ Status: 0 }, { PoPProcSeq: 901 }] });
    const svc = new PlanCreateService(executor, repo, config('true'));
    const res = await svc.savePlan({ rows: [A_ROW] });
    expect(calls.map((c) => c.key)).toEqual(['savePlan']);
    expect(calls[0].rows).toHaveLength(1);
    expect(res.ok).toBe(true);
    expect(res.mintedPoPProcSeq).toBe(901);
  });

  it('저장 실패 시 ok:false, mintedPoPProcSeq:null', async () => {
    const { executor } = makeExecutor({ ok: false, rows: [A_ROW] });
    const svc = new PlanCreateService(executor, repo, config('true'));
    const res = await svc.savePlan({ rows: [A_ROW] });
    expect(res.ok).toBe(false);
    expect(res.mintedPoPProcSeq).toBeNull();
  });
});
