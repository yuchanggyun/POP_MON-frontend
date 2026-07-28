import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  DB_TOUCH_SENTINEL,
  makeMetaCrudExecutorProbe,
} from '@test-utils/meta-crud-executor-probe';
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

// ── 혼합 저장 차단 실증 (ARCH-01 B안, PgmSeq 2003570) ────────────────────────
// P1이 마스터(evdm_SPDPOPBaseProcessCheck)·디테일(evdm_SPDLocationItemCheck) **양쪽**이라
// 두 그리드를 각각 검증한다.
describe('BaseProcessService.save — 혼합 저장 차단', () => {
  const M_A = { WorkingTag: 'A', ProcSeq: 0, ProcName: '신공정', Remark: '', FileSeq: 0 };
  const M_A2 = { WorkingTag: 'A', ProcSeq: 0, ProcName: '신공정2', Remark: '', FileSeq: 0 };
  const M_U = { WorkingTag: 'U', ProcSeq: 499, ProcName: '이름변경', Remark: '', FileSeq: 0 };
  const M_D = { WorkingTag: 'D', ProcSeq: 498, ProcName: '', Remark: '', FileSeq: 0 };
  const dBase = { ProcLocSeq: 56, ProcTypeSeq: 187, IsDefault: '0', ProcLocName: 'x', ProcTypeName: 'y' };
  const D_A = { ...dBase, WorkingTag: 'A', LocSeq: 0 };
  const D_A2 = { ...dBase, WorkingTag: 'A', LocSeq: 0, ProcLocSeq: 57 };
  const D_U = { ...dBase, WorkingTag: 'U', LocSeq: 670 };
  const D_D = { ...dBase, WorkingTag: 'D', LocSeq: 669 };

  function withRealEngine() {
    const probe = makeMetaCrudExecutorProbe();
    const env: Record<string, string> = {
      POP_META_BASEPROC_WRITE_ENABLED: 'true',
      POP_META_USER_SEQ: '603',
    };
    const svc = new BaseProcessService(
      probe.executor,
      { listLocations: jest.fn(), listProcTypes: jest.fn() } as never,
      { get: (k: string) => env[k] } as never,
    );
    return { probe, svc };
  }

  it.each([
    ['마스터 A+U', { master: [M_A, M_U], detail: [], selectedProcSeq: 0 }],
    ['마스터 U+A', { master: [M_U, M_A], detail: [], selectedProcSeq: 0 }],
    ['마스터 A+D', { master: [M_A, M_D], detail: [], selectedProcSeq: 0 }],
    ['디테일 A+U', { master: [], detail: [D_A, D_U], selectedProcSeq: 499 }],
    ['디테일 U+A', { master: [], detail: [D_U, D_A], selectedProcSeq: 499 }],
  ])('%s → 400 + DB 무접촉', async (_label, body) => {
    const { probe, svc } = withRealEngine();
    await expect(svc.save(body)).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.save(body)).rejects.toThrow(/ARCH-01/);
    expect(probe.getPoolCalls()).toBe(0);
  });

  it('마스터 A(단일) + 디테일 혼합 → 마스터 체인조차 실행되지 않는다(원자성)', async () => {
    const { probe, svc } = withRealEngine();
    await expect(
      svc.save({ master: [M_A], detail: [D_U, D_A], selectedProcSeq: 0 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(probe.getPoolCalls()).toBe(0); // saveMaster가 먼저 커밋되지 않았다
  });

  it.each([
    ['마스터 A만', { master: [M_A, M_A2], detail: [], selectedProcSeq: 0 }],
    ['마스터 U만', { master: [M_U], detail: [], selectedProcSeq: 499 }],
    ['디테일 A만', { master: [], detail: [D_A, D_A2], selectedProcSeq: 499 }],
    ['디테일 U+D', { master: [], detail: [D_U, D_D], selectedProcSeq: 499 }],
    ['마스터 U + 디테일 A (그리드 분리 → 봉투도 분리)', { master: [M_U], detail: [D_A], selectedProcSeq: 499 }],
  ])('%s → 기존 동작 유지(가드 통과 후 체인 진입)', async (_label, body) => {
    const { probe, svc } = withRealEngine();
    const err = await svc.save(body).then(
      () => null,
      (e: unknown) => e,
    );
    expect(err).not.toBeInstanceOf(BadRequestException);
    expect((err as Error).message).toBe(DB_TOUCH_SENTINEL);
    expect(probe.getPoolCalls()).toBe(1);
  });
});
