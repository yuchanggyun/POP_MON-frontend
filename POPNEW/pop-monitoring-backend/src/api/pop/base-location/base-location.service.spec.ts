import { ForbiddenException } from '@nestjs/common';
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
