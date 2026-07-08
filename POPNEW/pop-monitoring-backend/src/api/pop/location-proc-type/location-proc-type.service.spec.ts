import { ForbiddenException } from '@nestjs/common';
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
