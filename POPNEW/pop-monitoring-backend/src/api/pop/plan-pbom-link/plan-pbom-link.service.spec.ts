import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MetaCrudExecutor } from '../meta-crud/meta-crud.executor';
import { PlanPbomLinkRepository } from './plan-pbom-link.repository';
import { PlanPbomLinkService } from './plan-pbom-link.service';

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
const repo = {} as PlanPbomLinkRepository;
const config = (gate: string | undefined) =>
  ({ get: (k: string) => (k === 'POP_META_PLANPBOMLINK_WRITE_ENABLED' ? gate : '603') }) as unknown as ConfigService;

const ROW = {
  WorkingTag: 'A', TemplateSeq: 10, POPProcTypeSeq: 5, POPProcTypeName: 'P', ProcTypeSeq: 7, ProcTypeName: 'x',
};

describe('PlanPbomLinkService.save', () => {
  it('게이트 미개방이면 403 (실행기 호출 0)', async () => {
    const { executor, calls } = makeExecutor();
    const svc = new PlanPbomLinkService(executor, repo, config(undefined));
    await expect(svc.save({ rows: [ROW] })).rejects.toBeInstanceOf(ForbiddenException);
    expect(calls).toHaveLength(0);
  });

  it('게이트 개방 + rows:[] → 실행기 미호출 + ok:true(빈 저장)', async () => {
    const { executor, calls } = makeExecutor();
    const svc = new PlanPbomLinkService(executor, repo, config('true'));
    const res = await svc.save({ rows: [] });
    expect(res.ok).toBe(true);
    expect(res.result).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it('게이트 개방: 단일 save 체인 실행', async () => {
    const { executor, calls } = makeExecutor();
    const svc = new PlanPbomLinkService(executor, repo, config('true'));
    const res = await svc.save({ rows: [ROW] });
    expect(res.ok).toBe(true);
    expect(calls.map((c) => c.key)).toEqual(['save']);
    expect(calls[0].rows).toHaveLength(1);
  });

  it('저장 실패 시 ok:false', async () => {
    const { executor } = makeExecutor(false);
    const svc = new PlanPbomLinkService(executor, repo, config('true'));
    const res = await svc.save({ rows: [ROW] });
    expect(res.ok).toBe(false);
  });
});
