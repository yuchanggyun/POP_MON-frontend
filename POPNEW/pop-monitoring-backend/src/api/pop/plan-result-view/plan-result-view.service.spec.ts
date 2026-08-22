import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MetaCrudExecutor } from '../meta-crud/meta-crud.executor';
import { PlanResultViewRepository } from './plan-result-view.repository';
import { PlanResultViewService } from './plan-result-view.service';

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
const repo = {} as PlanResultViewRepository;
const config = (gate: string | undefined) =>
  ({ get: (k: string) => (k === 'POP_META_PLANRESULT_WRITE_ENABLED' ? gate : '603') }) as unknown as ConfigService;

const SHIFT_ALL_ROW = { PoPProcSeq: 900, ProdPlanSeq: 100, AddDate: 3, ProcSeq: 1 };

describe('PlanResultViewService.shiftAll', () => {
  it('게이트 미개방이면 403 (실행기 호출 0)', async () => {
    const { executor, calls } = makeExecutor();
    const svc = new PlanResultViewService(executor, repo, config(undefined));
    await expect(svc.shiftAll({ rows: [SHIFT_ALL_ROW] })).rejects.toBeInstanceOf(ForbiddenException);
    expect(calls).toHaveLength(0);
  });

  it('게이트 개방 + rows:[] → 실행기 미호출 + ok:true(빈 저장)', async () => {
    const { executor, calls } = makeExecutor();
    const svc = new PlanResultViewService(executor, repo, config('true'));
    const res = await svc.shiftAll({ rows: [] });
    expect(res).toEqual({ ok: true, result: null });
    expect(calls).toHaveLength(0);
  });

  it('게이트 개방 + 정상행 → execWriteChain(REGISTRY, shiftAll, …) 호출', async () => {
    const { executor, calls } = makeExecutor({ ok: true, rows: [] });
    const svc = new PlanResultViewService(executor, repo, config('true'));
    const res = await svc.shiftAll({ rows: [SHIFT_ALL_ROW] });
    expect(calls.map((c) => c.key)).toEqual(['shiftAll']);
    expect(res.ok).toBe(true);
  });

  it('★같은 계획 3중복 입력 → dedupe된 1행으로 execWriteChain 호출됨(첫 행 유지, 계약 5필드만)', async () => {
    const { executor, calls } = makeExecutor({ ok: true, rows: [] });
    const svc = new PlanResultViewService(executor, repo, config('true'));
    await svc.shiftAll({
      rows: [SHIFT_ALL_ROW, { ...SHIFT_ALL_ROW, ProcSeq: 2, AddDate: 5 }, { ...SHIFT_ALL_ROW, ProcSeq: 3, AddDate: 7 }],
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].rows).toHaveLength(1);
    // 첫 행(AddDate=3) 유지 확인 + ProcSeq 등 여분 필드는 계약 5필드 화이트리스트에서 배제됨
    expect(calls[0].rows[0]).toMatchObject({ PoPProcSeq: 900, ProdPlanSeq: 100, AddDate: 3 });
    expect((calls[0].rows[0] as Row).ProcSeq).toBeUndefined();
  });

  it('저장 실패 시 ok:false', async () => {
    const { executor } = makeExecutor({ ok: false, rows: [SHIFT_ALL_ROW] });
    const svc = new PlanResultViewService(executor, repo, config('true'));
    const res = await svc.shiftAll({ rows: [SHIFT_ALL_ROW] });
    expect(res.ok).toBe(false);
  });
});
