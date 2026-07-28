import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  DB_TOUCH_SENTINEL,
  makeMetaCrudExecutorProbe,
} from '@test-utils/meta-crud-executor-probe';
import { LocationProcTypeService } from './location-proc-type.service';

function makeService(env: Record<string, string>, execQuery = jest.fn(), execWriteChain = jest.fn()) {
  const executor = { execQuery, execWriteChain };
  const repo = { listProcs: jest.fn().mockResolvedValue([]), listLocations: jest.fn().mockResolvedValue([]), listBizUnits: jest.fn().mockResolvedValue([]) };
  const config = { get: (k: string) => env[k] };
  return new LocationProcTypeService(executor as never, repo as never, config as never);
}

describe('LocationProcTypeService', () => {
  it('list: 무정렬 SP 결과를 ProcLocSeq,ProcSeq,LocSeq로 정렬 + 필터 파라미터', async () => {
    const execQuery = jest.fn().mockResolvedValue([
      { ProcLocSeq: 5, ProcSeq: '2', LocSeq: 9 },
      { ProcLocSeq: 5, ProcSeq: '2', LocSeq: 1 },
      { ProcLocSeq: 2, ProcSeq: '9', LocSeq: 3 },
    ]);
    const svc = makeService({}, execQuery);
    const rows = await svc.list('3', 0, 0);
    expect(rows.map((r) => [r.ProcLocSeq, String(r.ProcSeq), r.LocSeq])).toEqual([[2, '9', 3], [5, '2', 1], [5, '2', 9]]);
    expect(execQuery.mock.calls[0][2]).toEqual({ ProcSeq: 3, ProcLocSeq: 0, BizUnit: 0 });
  });

  it('save: 게이트 미설정 시 403, 실행기 미호출', async () => {
    const execWriteChain = jest.fn();
    const svc = makeService({}, jest.fn(), execWriteChain);
    await expect(
      svc.save([{ WorkingTag: 'A', ProcLocSeq: 137, ProcSeq: '3', LocSeq: 0, IsDefault: '0', ProcName: 'x', ProcLocName: 'y' }]),
    ).rejects.toThrow(ForbiddenException);
    expect(execWriteChain).not.toHaveBeenCalled();
  });

  it('save: 게이트 true면 체인 실행 (screenKey locationProcType, userSeq=env)', async () => {
    const execWriteChain = jest.fn().mockResolvedValue({ ok: true, rows: [] });
    const svc = makeService({ POP_META_LOCPROC_WRITE_ENABLED: 'true', POP_META_USER_SEQ: '603' }, jest.fn(), execWriteChain);
    await svc.save([{ WorkingTag: 'A', ProcLocSeq: 137, ProcSeq: '3', LocSeq: 0, IsDefault: '0', ProcName: 'x', ProcLocName: 'y' }]);
    expect(execWriteChain).toHaveBeenCalledWith(
      expect.objectContaining({ screenKey: 'locationProcType' }), 'save',
      [{ WorkingTag: 'A', ProcLocSeq: 137, ProcSeq: '3', ProcTypeSeq: 0, LocSeq: 0, IsDefault: '0', ProcName: 'x', ProcLocName: 'y' }], 603,
    );
  });

  it('lookups: 3콤보 병합 반환', async () => {
    const svc = makeService({});
    (svc as unknown as { repo: { listProcs: jest.Mock; listLocations: jest.Mock; listBizUnits: jest.Mock } }).repo = {
      listProcs: jest.fn().mockResolvedValue([{ seq: 3, name: '조립' }]),
      listLocations: jest.fn().mockResolvedValue([{ seq: 137, name: '도장' }]),
      listBizUnits: jest.fn().mockResolvedValue([{ seq: 2, name: 'FE' }]),
    };
    const lk = await svc.lookups();
    expect(lk).toEqual({ procs: [{ seq: 3, name: '조립' }], locations: [{ seq: 137, name: '도장' }], bizUnits: [{ seq: 2, name: 'FE' }] });
  });
});

// ── 혼합 저장 차단 실증 (ARCH-01 B안, PgmSeq 2003594 · P1 evdm_SPDLocationItemCheck_WEB) ──
describe('LocationProcTypeService.save — 혼합 저장 차단', () => {
  const base = { ProcLocSeq: 137, ProcSeq: '3', IsDefault: '0', ProcName: 'x', ProcLocName: 'y' };
  const A = { ...base, WorkingTag: 'A', LocSeq: 0 };
  const A2 = { ...base, WorkingTag: 'A', LocSeq: 0, ProcSeq: '4' };
  const U = { ...base, WorkingTag: 'U', LocSeq: 670 };
  const D = { ...base, WorkingTag: 'D', LocSeq: 669 };

  function withRealEngine() {
    const probe = makeMetaCrudExecutorProbe();
    const env: Record<string, string> = {
      POP_META_LOCPROC_WRITE_ENABLED: 'true',
      POP_META_USER_SEQ: '603',
    };
    const svc = new LocationProcTypeService(
      probe.executor,
      {} as never,
      { get: (k: string) => env[k] } as never,
    );
    return { probe, svc };
  }

  it.each([
    ['A+U', [A, U]],
    ['U+A', [U, A]],
    ['A+D', [A, D]],
  ])('%s 혼합 → 400 + DB 무접촉', async (_label, rows) => {
    const { probe, svc } = withRealEngine();
    await expect(svc.save(rows)).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.save(rows)).rejects.toThrow(/ARCH-01/);
    expect(probe.getPoolCalls()).toBe(0);
  });

  it.each([
    ['A만', [A, A2]],
    ['U만', [U]],
    ['D만', [D]],
    ['U+D', [U, D]],
  ])('%s → 기존 동작 유지(가드 통과 후 체인 진입)', async (_label, rows) => {
    const { probe, svc } = withRealEngine();
    const err = await svc.save(rows).then(
      () => null,
      (e: unknown) => e,
    );
    expect(err).not.toBeInstanceOf(BadRequestException);
    expect((err as Error).message).toBe(DB_TOUCH_SENTINEL);
    expect(probe.getPoolCalls()).toBe(1);
  });
});
