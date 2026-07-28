import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  DB_TOUCH_SENTINEL,
  makeMetaCrudExecutorProbe,
} from '@test-utils/meta-crud-executor-probe';
import { BaseLocationService } from './base-location.service';

function makeService(env: Record<string, string>, execQuery = jest.fn(), execWriteChain = jest.fn()) {
  const executor = { execQuery, execWriteChain };
  const repo = { listBizUnits: jest.fn().mockResolvedValue([]) };
  const config = { get: (k: string) => env[k] };
  return new BaseLocationService(executor as never, repo as never, config as never);
}

describe('BaseLocationService', () => {
  it('list: 무정렬 SP 결과를 BizUnit,ProcLocSeq로 정렬', async () => {
    const execQuery = jest.fn().mockResolvedValue([
      { BizUnit: 5, ProcLocSeq: 3 }, { BizUnit: 2, ProcLocSeq: 9 }, { BizUnit: 2, ProcLocSeq: 1 },
    ]);
    const svc = makeService({}, execQuery);
    const rows = await svc.list('', 0);
    expect(rows.map((r) => [r.BizUnit, r.ProcLocSeq])).toEqual([[2, 1], [2, 9], [5, 3]]);
    expect(execQuery.mock.calls[0][2]).toEqual({ ProcLocName: '', BizUnit: 0 });
  });

  it('save: 게이트 미설정 시 403, 실행기 미호출', async () => {
    const execWriteChain = jest.fn();
    const svc = makeService({}, jest.fn(), execWriteChain);
    await expect(
      svc.save([{ WorkingTag: 'A', BizUnit: 2, ProcLocSeq: 0, ProcLocName: 'x' }]),
    ).rejects.toThrow(ForbiddenException);
    expect(execWriteChain).not.toHaveBeenCalled();
  });

  it('save: 게이트 true면 체인 실행 (userSeq=env)', async () => {
    const execWriteChain = jest.fn().mockResolvedValue({ ok: true, rows: [] });
    const svc = makeService(
      { POP_META_LOCATION_WRITE_ENABLED: 'true', POP_META_USER_SEQ: '603' },
      jest.fn(), execWriteChain,
    );
    await svc.save([{ WorkingTag: 'A', BizUnit: 2, ProcLocSeq: 0, ProcLocName: 'x' }]);
    expect(execWriteChain).toHaveBeenCalledWith(
      expect.objectContaining({ screenKey: 'baseLocation' }), 'save',
      [{ WorkingTag: 'A', BizUnit: 2, BizUnitName: '', ProcLocSeq: 0, ProcLocName: 'x' }], 603,
    );
  });
});

// ── 혼합 저장 차단 실증 (ARCH-01 B안, PgmSeq 2003588 · P1 evdm_SPDLocationCheck) ──
// 스텁 실행기가 아니라 **진짜 MetaCrudExecutor**를 주입한다. 스텁이면 엔진 가드가 아예 안 돈다.
describe('BaseLocationService.save — 혼합 저장 차단', () => {
  const A = { WorkingTag: 'A', BizUnit: 2, ProcLocSeq: 0, ProcLocName: '신규' };
  const A2 = { WorkingTag: 'A', BizUnit: 2, ProcLocSeq: 0, ProcLocName: '신규2' };
  const U = { WorkingTag: 'U', BizUnit: 2, ProcLocSeq: 66, ProcLocName: '수정' };
  const D = { WorkingTag: 'D', BizUnit: 2, ProcLocSeq: 65, ProcLocName: '' };

  function withRealEngine() {
    const probe = makeMetaCrudExecutorProbe();
    const env: Record<string, string> = {
      POP_META_LOCATION_WRITE_ENABLED: 'true',
      POP_META_USER_SEQ: '603',
    };
    const svc = new BaseLocationService(
      probe.executor,
      { listBizUnits: jest.fn() } as never,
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
