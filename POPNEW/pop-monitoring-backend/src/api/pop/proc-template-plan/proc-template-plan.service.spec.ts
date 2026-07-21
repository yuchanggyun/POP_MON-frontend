import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MetaCrudExecutor } from '../meta-crud/meta-crud.executor';
import { ProcTemplatePlanRepository } from './proc-template-plan.repository';
import { ProcTemplatePlanService } from './proc-template-plan.service';

type Row = Record<string, unknown>;

function makeExecutor(writeOk = true) {
  const calls: { key: string; rows: Row[] }[] = [];
  const executor = {
    execQuery: jest.fn(async () => [] as Row[]),
    execWriteChain: jest.fn(async (_reg, key: string, rows: readonly Row[]) => {
      calls.push({ key, rows: rows as Row[] });
      return { ok: writeOk, rows: rows as Row[] };
    }),
  } as unknown as MetaCrudExecutor;
  return { executor, calls };
}
const repo = {} as ProcTemplatePlanRepository;
const config = (gate: string | undefined) =>
  ({ get: (k: string) => (k === 'POP_META_TEMPLATEPLAN_WRITE_ENABLED' ? gate : '603') }) as unknown as ConfigService;

const ROW = {
  TemplateSeq: 33, TemplatProcNo: '1', ProcTypeSeq: 55, ProcTypeProcNo: '1', ProcSeq: 7,
  ProcLocSeq: 12, WorkStrDay: '1', WorkStrTime: '', WorkEndDay: '2', WorkEndTime: '', WorkerQty: 3,
};

describe('ProcTemplatePlanService.save', () => {
  it('게이트 미개방이면 403 (실행기 호출 0)', async () => {
    const { executor, calls } = makeExecutor();
    const svc = new ProcTemplatePlanService(executor, repo, config(undefined));
    await expect(svc.save({ rows: [ROW] })).rejects.toBeInstanceOf(ForbiddenException);
    expect(calls).toHaveLength(0);
  });

  it('게이트 개방: 단일 save 체인 실행(ProcTypeSeq>0 행만)', async () => {
    const { executor, calls } = makeExecutor();
    const svc = new ProcTemplatePlanService(executor, repo, config('true'));
    const res = await svc.save({ rows: [ROW, { ...ROW, ProcTypeSeq: 0 }] });
    expect(res.ok).toBe(true);
    expect(calls.map((c) => c.key)).toEqual(['save']);
    expect(calls[0].rows).toHaveLength(1); // ProcTypeSeq=0 제외
    expect(calls[0].rows[0].WorkStrDay).toBe('1');
  });

  it('전 행 ProcTypeSeq<=0이면 실행기 미호출 + ok:true(빈 저장)', async () => {
    const { executor, calls } = makeExecutor();
    const svc = new ProcTemplatePlanService(executor, repo, config('true'));
    const res = await svc.save({ rows: [{ ...ROW, ProcTypeSeq: 0 }] });
    expect(res.ok).toBe(true);
    expect(calls).toHaveLength(0);
    expect(res.result).toBeNull();
  });

  it('저장 실패 시 ok:false', async () => {
    const { executor } = makeExecutor(false);
    const svc = new ProcTemplatePlanService(executor, repo, config('true'));
    const res = await svc.save({ rows: [ROW] });
    expect(res.ok).toBe(false);
  });
});
