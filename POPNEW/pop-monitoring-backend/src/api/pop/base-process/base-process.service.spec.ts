import { BadRequestException, ForbiddenException } from '@nestjs/common';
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

  it('save: 마스터 U(rename) + 디테일 + selectedProcSeq>0 → saveMaster(U) 실행 후 selectedProcSeq를 디테일에 주입(시드 부모키가 채번없음에 덮이지 않음)', async () => {
    const order: string[] = [];
    const ewc = jest.fn().mockImplementation((_reg, chain: string) => {
      order.push(chain);
      // U 마스터는 채번(A행) 없이 에코만 — export 스칼라 없음 → 시드 부모키 유지되어야 함
      return Promise.resolve({ ok: true, rows: [{ WorkingTag: 'U', ProcSeq: 55 }] });
    });
    const svc = make(
      { POP_META_BASEPROC_WRITE_ENABLED: 'true' },
      jest.fn(),
      ewc,
    );
    await svc.save({
      master: [
        {
          WorkingTag: 'U',
          ProcSeq: 55,
          ProcName: '이름변경',
          Remark: '',
          FileSeq: 0,
        },
      ],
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
    expect(order).toEqual(['saveMaster', 'saveDetail']); // 마스터 U 먼저, 디테일 나중
    const detailCall = ewc.mock.calls.find((c) => c[1] === 'saveDetail');
    expect(
      String((detailCall![2] as Array<Record<string, unknown>>)[0].ProcSeq),
    ).toBe('55'); // 채번 없음 → 시드 selectedProcSeq 유지
  });

  it('save: 신규 마스터 A + 디테일 + selectedProcSeq>0 → BadRequest, 실행기 미호출(오귀속 차단)', async () => {
    const ewc = jest.fn();
    const svc = make({ POP_META_BASEPROC_WRITE_ENABLED: 'true' }, jest.fn(), ewc);
    await expect(
      svc.save({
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
            WorkingTag: 'U',
            ProcLocSeq: 1,
            ProcTypeSeq: 1,
            LocSeq: 5,
            IsDefault: '0',
            ProcLocName: 'x',
            ProcTypeName: 'y',
          },
        ],
        selectedProcSeq: 55,
      }),
    ).rejects.toThrow(BadRequestException);
    expect(ewc).not.toHaveBeenCalled();
  });

  it('save: 신규 마스터 A 2개 + 디테일 → BadRequest(부모 특정 불가), 실행기 미호출', async () => {
    const ewc = jest.fn();
    const svc = make({ POP_META_BASEPROC_WRITE_ENABLED: 'true' }, jest.fn(), ewc);
    await expect(
      svc.save({
        master: [
          { WorkingTag: 'A', ProcSeq: 0, ProcName: 'a', Remark: '', FileSeq: 0 },
          { WorkingTag: 'A', ProcSeq: 0, ProcName: 'b', Remark: '', FileSeq: 0 },
        ],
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
        selectedProcSeq: 0,
      }),
    ).rejects.toThrow(BadRequestException);
    expect(ewc).not.toHaveBeenCalled();
  });

  it('save: 마스터 A+D 혼재 + 디테일 → BadRequest(흐름 모호), 실행기 미호출', async () => {
    const ewc = jest.fn();
    const svc = make({ POP_META_BASEPROC_WRITE_ENABLED: 'true' }, jest.fn(), ewc);
    await expect(
      svc.save({
        master: [
          { WorkingTag: 'A', ProcSeq: 0, ProcName: 'a', Remark: '', FileSeq: 0 },
          { WorkingTag: 'D', ProcSeq: 9, ProcName: 'b', Remark: '', FileSeq: 0 },
        ],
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
        selectedProcSeq: 0,
      }),
    ).rejects.toThrow(BadRequestException);
    expect(ewc).not.toHaveBeenCalled();
  });

  it('save: 마스터 D + 디테일 D → 디테일 체인 먼저 → 마스터 체인(FK 순서), 고아 재확인 [] → 성공', async () => {
    const order: string[] = [];
    const ewc = jest.fn().mockImplementation((_reg, chain: string) => {
      order.push(chain);
      return Promise.resolve({ ok: true, rows: [] });
    });
    // 고아 재확인: 디테일 삭제 후 남은 디테일 없음
    const execQuery = jest.fn().mockResolvedValue([]);
    const svc = make(
      { POP_META_BASEPROC_WRITE_ENABLED: 'true' },
      execQuery,
      ewc,
    );
    const res = await svc.save({
      master: [
        { WorkingTag: 'D', ProcSeq: 500, ProcName: 'NZ', Remark: '', FileSeq: 0 },
      ],
      detail: [
        {
          WorkingTag: 'D',
          ProcLocSeq: 56,
          ProcTypeSeq: 187,
          LocSeq: 671,
          IsDefault: '0',
          ProcLocName: 'x',
          ProcTypeName: 'y',
        },
      ],
      selectedProcSeq: 500,
    });
    expect(order).toEqual(['saveDetail', 'saveMaster']); // 디테일 먼저, 마스터 나중
    expect(execQuery.mock.calls[0][1]).toBe('detailList');
    expect(execQuery.mock.calls[0][2]).toEqual({ ProcSeq: 500 });
    expect(res.ok).toBe(true);
  });

  it('save: 마스터 D, 디테일 요청 없음 + 고아 재확인에 남은 디테일 → BadRequest, 마스터 체인 미호출', async () => {
    const ewc = jest.fn();
    const execQuery = jest.fn().mockResolvedValue([{ ProcLocSeq: 1 }]); // 남은 디테일 존재
    const svc = make(
      { POP_META_BASEPROC_WRITE_ENABLED: 'true' },
      execQuery,
      ewc,
    );
    await expect(
      svc.save({
        master: [
          {
            WorkingTag: 'D',
            ProcSeq: 500,
            ProcName: 'NZ',
            Remark: '',
            FileSeq: 0,
          },
        ],
        detail: [],
        selectedProcSeq: 500,
      }),
    ).rejects.toThrow(BadRequestException);
    expect(ewc).not.toHaveBeenCalled();
  });
});
