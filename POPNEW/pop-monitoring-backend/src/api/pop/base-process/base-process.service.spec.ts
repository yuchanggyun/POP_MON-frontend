import { ForbiddenException } from '@nestjs/common';
import { BaseProcessService } from './base-process.service';

function make(
  env: Record<string, string>,
  execQuery = jest.fn(),
  execWriteChain = jest.fn(),
) {
  const repo = {
    listLocations: jest.fn().mockResolvedValue([]),
    listProcTypes: jest.fn().mockResolvedValue([]),
  };
  const config = { get: (k: string) => env[k] };
  return new BaseProcessService(
    { execQuery, execWriteChain } as never,
    repo as never,
    config as never,
  );
}

describe('BaseProcessService', () => {
  it('list 정렬 ProcName,ProcSeq + query 파라미터', async () => {
    const execQuery = jest.fn().mockResolvedValue([
      { ProcName: 'B', ProcSeq: 2 },
      { ProcName: 'A', ProcSeq: 9 },
      { ProcName: 'A', ProcSeq: 1 },
    ]);
    const svc = make({}, execQuery);
    const r = await svc.list('조립');
    expect(r.map((x) => [x.ProcName, x.ProcSeq])).toEqual([
      ['A', 1],
      ['A', 9],
      ['B', 2],
    ]);
    expect(execQuery.mock.calls[0][1]).toBe('masterList');
    expect(execQuery.mock.calls[0][2]).toEqual({ ProcName: '조립' });
  });

  it('save 게이트 미설정 403·실행기 미호출', async () => {
    const ewc = jest.fn();
    const svc = make({}, jest.fn(), ewc);
    await expect(
      svc.save({
        master: [],
        detail: [
          {
            WorkingTag: 'A',
            ProcLocSeq: 1,
            ProcTypeSeq: 1,
            LocSeq: 0,
            IsDefault: '0',
            ProcLocName: 'x',
            ProcTypeName: 'y',
          },
        ],
        selectedProcSeq: 5,
      }),
    ).rejects.toThrow(ForbiddenException);
    expect(ewc).not.toHaveBeenCalled();
  });

  it('save: 마스터 먼저 → 채번 ProcSeq를 디테일에 주입 → 디테일 저장', async () => {
    const ewc = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        rows: [{ WorkingTag: 'A', ProcSeq: 300, Status: 0 }],
      }) // saveMaster
      .mockResolvedValueOnce({ ok: true, rows: [] }); // saveDetail
    const svc = make(
      { POP_META_BASEPROC_WRITE_ENABLED: 'true', POP_META_USER_SEQ: '603' },
      jest.fn(),
      ewc,
    );
    await svc.save({
      master: [
        {
          WorkingTag: 'A',
          ProcSeq: 0,
          ProcName: '신공정',
          Remark: '',
          FileSeq: 0,
        },
      ],
      detail: [
        {
          WorkingTag: 'A',
          ProcLocSeq: 137,
          ProcTypeSeq: 1601,
          LocSeq: 0,
          IsDefault: '0',
          ProcLocName: '도장',
          ProcTypeName: 'FE',
        },
      ],
      selectedProcSeq: 0,
    });
    expect(ewc.mock.calls[0][1]).toBe('saveMaster');
    // 디테일 호출에 주입된 ProcSeq='300'(문자열)
    const detailRows = ewc.mock.calls[1][2] as Array<Record<string, unknown>>;
    expect(ewc.mock.calls[1][1]).toBe('saveDetail');
    expect(String(detailRows[0].ProcSeq)).toBe('300');
  });

  it('save: 기존 마스터(selectedProcSeq>0, 마스터 변경 없음)면 selectedProcSeq를 디테일에 주입', async () => {
    const ewc = jest.fn().mockResolvedValue({ ok: true, rows: [] });
    const svc = make(
      { POP_META_BASEPROC_WRITE_ENABLED: 'true' },
      jest.fn(),
      ewc,
    );
    await svc.save({
      master: [],
      detail: [
        {
          WorkingTag: 'A',
          ProcLocSeq: 1,
          ProcTypeSeq: 1,
          LocSeq: 0,
          IsDefault: '0',
          ProcLocName: 'x',
          ProcTypeName: 'y',
        },
      ],
      selectedProcSeq: 55,
    });
    // 마스터 dirty 없으면 saveMaster 스킵, 디테일만
    const detailCall = ewc.mock.calls.find((c) => c[1] === 'saveDetail');
    expect(
      String((detailCall![2] as Array<Record<string, unknown>>)[0].ProcSeq),
    ).toBe('55');
  });
});
