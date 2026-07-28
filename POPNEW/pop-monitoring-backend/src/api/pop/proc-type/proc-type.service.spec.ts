import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  DB_TOUCH_SENTINEL,
  makeMetaCrudExecutorProbe,
} from '@test-utils/meta-crud-executor-probe';
import { ProcTypeService } from './proc-type.service';

function make(
  env: Record<string, string>,
  execWriteChain = jest.fn(),
  execQuery = jest.fn(),
) {
  const repo = {
    listProcs: jest.fn().mockResolvedValue([]),
    listWorkCenters: jest.fn().mockResolvedValue([]),
    listFactUnits: jest.fn().mockResolvedValue([]),
    listMovTypes: jest.fn().mockResolvedValue([]),
    listTimeUnits: jest.fn().mockResolvedValue([]),
    listItemsByProcType: jest.fn().mockResolvedValue([]),
  };
  const config = { get: (k: string) => env[k] };
  return new ProcTypeService(
    { execQuery, execWriteChain } as never,
    repo as never,
    config as never,
  );
}

const detailA = {
  WorkingTag: 'A',
  ProcNo: 1,
  ProcSeq: 1601,
  ProcName: '조립',
  IsProcQC: '0',
  IsLastProc: '1',
  IsBNProc: '0',
  IsCriticalPath: '0',
  OverLapRate: 0,
  ToProcNo: 0,
  SMToProcMovQty: 0,
  BizUnit: 3,
  WC: 0,
  TimeUnit: 6050,
  StdWorkTime: 1,
};

describe('ProcTypeService', () => {
  it('list 정렬 ProcTypeName + query 파라미터', async () => {
    const execQuery = jest.fn().mockResolvedValue([
      { ProcTypeSeq: 2, ProcTypeName: 'B' },
      { ProcTypeSeq: 9, ProcTypeName: 'A' },
    ]);
    const svc = make({}, jest.fn(), execQuery);
    const r = await svc.list('C');
    expect(r.map((x) => x.ProcTypeName)).toEqual(['A', 'B']);
    expect(execQuery.mock.calls[0][1]).toBe('masterList');
    expect(execQuery.mock.calls[0][2]).toEqual({ ProcTypeName: 'C' });
  });

  it('save 게이트 미설정 403·실행기 미호출', async () => {
    const ewc = jest.fn();
    const svc = make({}, ewc);
    await expect(
      svc.save({ master: [], detail: [detailA], selectedProcTypeSeq: 5 }),
    ).rejects.toThrow(ForbiddenException);
    expect(ewc).not.toHaveBeenCalled();
  });

  it('모호부모: 신규 마스터(A)+기존 selected 혼재 거부, 실행기 미호출', async () => {
    const ewc = jest.fn();
    const svc = make({ POP_META_PROCTYPE_WRITE_ENABLED: 'true' }, ewc);
    await expect(
      svc.save({
        master: [
          { WorkingTag: 'A', ProcTypeSeq: 0, ProcTypeName: 'n', Remark: '' },
        ],
        detail: [detailA],
        selectedProcTypeSeq: 55,
      }),
    ).rejects.toThrow(BadRequestException);
    expect(ewc).not.toHaveBeenCalled();
  });

  it('모호부모: 신규 마스터 A 2개 + 디테일 거부', async () => {
    const ewc = jest.fn();
    const svc = make({ POP_META_PROCTYPE_WRITE_ENABLED: 'true' }, ewc);
    await expect(
      svc.save({
        master: [
          { WorkingTag: 'A', ProcTypeSeq: 0, ProcTypeName: 'a', Remark: '' },
          { WorkingTag: 'A', ProcTypeSeq: 0, ProcTypeName: 'b', Remark: '' },
        ],
        detail: [detailA],
        selectedProcTypeSeq: 0,
      }),
    ).rejects.toThrow(BadRequestException);
    expect(ewc).not.toHaveBeenCalled();
  });

  it('파이프라인 순서(master→item→sub) + ProcTypeSeq 주입 + Serl 피드포워드', async () => {
    const order: string[] = [];
    const ewc = jest.fn().mockImplementation((_reg, chain: string) => {
      order.push(chain);
      if (chain === 'saveMaster')
        return Promise.resolve({
          ok: true,
          rows: [{ WorkingTag: 'A', ProcTypeSeq: 900, Status: 0 }],
        });
      if (chain === 'saveItem')
        // ItemSave echoes minted Serl per row (실측: SP L440 SELECT * FROM #temp)
        return Promise.resolve({
          ok: true,
          rows: [
            {
              WorkingTag: 'A',
              ProcTypeSeq: 900,
              Serl: 1,
              BizUnit: 3,
              WC: 0,
              TimeUnit: 6050,
              StdWorkTime: 1,
              Status: 0,
            },
          ],
        });
      return Promise.resolve({ ok: true, rows: [] }); // saveSub
    });
    const svc = make({ POP_META_PROCTYPE_WRITE_ENABLED: 'true' }, ewc);
    const res = await svc.save({
      master: [
        { WorkingTag: 'A', ProcTypeSeq: 0, ProcTypeName: 'n', Remark: '' },
      ],
      detail: [detailA],
      selectedProcTypeSeq: 0,
    });
    expect(res.ok).toBe(true);
    expect(order).toEqual(['saveMaster', 'saveItem', 'saveSub']);
    // ProcTypeSeq 주입: saveItem 페이로드에 채번 900(int) 스탬프
    const itemRows = ewc.mock.calls.find(
      (c) => c[1] === 'saveItem',
    )![2] as Array<Record<string, unknown>>;
    expect(Number(itemRows[0].ProcTypeSeq)).toBe(900);
    // Serl 피드포워드: saveSub 페이로드 = saveItem 출력행 투영 → Serl=1 실림
    const subRows = ewc.mock.calls.find((c) => c[1] === 'saveSub')![2] as Array<
      Record<string, unknown>
    >;
    expect(subRows).toHaveLength(1);
    expect(Number(subRows[0].Serl)).toBe(1);
    expect(Number(subRows[0].ProcTypeSeq)).toBe(900);
    expect(Number(subRows[0].BizUnit)).toBe(3);
    // Sub 페이로드는 자원 6컬럼만 투영(ProcName 등 미포함)
    expect('ProcName' in subRows[0]).toBe(false);
  });

  it('기존 부모(selectedProcTypeSeq>0, 마스터 미변경): 부모키 시드 → item/sub만', async () => {
    const order: string[] = [];
    const ewc = jest.fn().mockImplementation((_reg, chain: string) => {
      order.push(chain);
      if (chain === 'saveItem')
        return Promise.resolve({
          ok: true,
          rows: [{ WorkingTag: 'A', ProcTypeSeq: 77, Serl: 3, BizUnit: 3 }],
        });
      return Promise.resolve({ ok: true, rows: [] });
    });
    const svc = make({ POP_META_PROCTYPE_WRITE_ENABLED: 'true' }, ewc);
    await svc.save({
      master: [],
      detail: [detailA],
      selectedProcTypeSeq: 77,
    });
    expect(order).toEqual(['saveItem', 'saveSub']); // 마스터 미변경 → saveMaster 스킵
    const itemRows = ewc.mock.calls.find(
      (c) => c[1] === 'saveItem',
    )![2] as Array<Record<string, unknown>>;
    expect(Number(itemRows[0].ProcTypeSeq)).toBe(77); // 시드 부모키 주입
  });

  it('마스터 D: saveMaster 계단삭제 후 saveSub reconcile(센티넬 Serl=0)로 Sub 고아 정리', async () => {
    const order: string[] = [];
    const ewc = jest.fn().mockImplementation((_reg, chain: string) => {
      order.push(chain);
      return Promise.resolve({ ok: true, rows: [] });
    });
    const svc = make({ POP_META_PROCTYPE_WRITE_ENABLED: 'true' }, ewc);
    const res = await svc.save({
      master: [
        { WorkingTag: 'D', ProcTypeSeq: 287, ProcTypeName: 'g', Remark: '' },
      ],
      detail: [],
      selectedProcTypeSeq: 287,
    });
    // 마스터 Save는 master+Item만 계단삭제(Sub 미정리) → 후행 saveSub가 전역 고아삭제 트리거
    expect(order).toEqual(['saveMaster', 'saveSub']);
    const subRows = ewc.mock.calls.find((c) => c[1] === 'saveSub')![2] as Array<
      Record<string, unknown>
    >;
    expect(subRows).toHaveLength(1); // 센티넬 1행(빈 페이로드는 실행기가 SubSave 스킵)
    expect(Number(subRows[0].Serl)).toBe(0); // Serl=0 → orphan-delete만, INSERT/UPDATE 미발생
    expect(res.ok).toBe(true);
  });

  it('detail A+D 혼재: saveSub 페이로드에서 D행 제외(재삽입 방지)', async () => {
    const ewc = jest.fn().mockImplementation((_reg, chain: string) => {
      if (chain === 'saveMaster')
        return Promise.resolve({
          ok: true,
          rows: [{ WorkingTag: 'A', ProcTypeSeq: 900, Status: 0 }],
        });
      if (chain === 'saveItem')
        // ItemSave는 A·D행 모두 echo(SELECT * FROM #temp)
        return Promise.resolve({
          ok: true,
          rows: [
            {
              WorkingTag: 'A',
              ProcTypeSeq: 900,
              Serl: 1,
              BizUnit: 3,
              WC: 0,
              TimeUnit: 6050,
              StdWorkTime: 1,
            },
            {
              WorkingTag: 'D',
              ProcTypeSeq: 900,
              Serl: 2,
              BizUnit: 3,
              WC: 0,
              TimeUnit: 6050,
              StdWorkTime: 1,
            },
          ],
        });
      return Promise.resolve({ ok: true, rows: [] });
    });
    const svc = make({ POP_META_PROCTYPE_WRITE_ENABLED: 'true' }, ewc);
    await svc.save({
      master: [
        { WorkingTag: 'A', ProcTypeSeq: 0, ProcTypeName: 'n', Remark: '' },
      ],
      detail: [detailA],
      selectedProcTypeSeq: 0,
    });
    const subRows = ewc.mock.calls.find((c) => c[1] === 'saveSub')![2] as Array<
      Record<string, unknown>
    >;
    expect(subRows).toHaveLength(1); // D행 제외 → A행만
    expect(Number(subRows[0].Serl)).toBe(1);
    expect(subRows.some((r) => String(r.WorkingTag) === 'D')).toBe(false);
  });

  it('detail 전량 D: saveSub 센티넬(Serl=0)로 호출되어 전역 고아삭제만 트리거', async () => {
    const ewc = jest.fn().mockImplementation((_reg, chain: string) => {
      if (chain === 'saveItem')
        return Promise.resolve({
          ok: true,
          rows: [
            {
              WorkingTag: 'D',
              ProcTypeSeq: 77,
              Serl: 5,
              BizUnit: 3,
              WC: 0,
              TimeUnit: 6050,
              StdWorkTime: 1,
            },
          ],
        });
      return Promise.resolve({ ok: true, rows: [] });
    });
    const svc = make({ POP_META_PROCTYPE_WRITE_ENABLED: 'true' }, ewc);
    await svc.save({
      master: [],
      detail: [{ WorkingTag: 'D', Serl: 5, ProcNo: 2 }],
      selectedProcTypeSeq: 77,
    });
    const subCall = ewc.mock.calls.find((c) => c[1] === 'saveSub');
    expect(subCall).toBeDefined();
    const subRows = subCall![2] as Array<Record<string, unknown>>;
    expect(subRows).toHaveLength(1);
    expect(Number(subRows[0].Serl)).toBe(0); // 센티넬 — D행(Serl=5)이 아니라 무해 센티넬
  });

  it('lookups: 5리스트 Promise.all 반환', async () => {
    const svc = make({});
    const lk = await svc.lookups();
    expect(Object.keys(lk).sort()).toEqual([
      'factUnits',
      'movTypes',
      'procs',
      'timeUnits',
      'workCenters',
    ]);
  });
});

// ── 혼합 저장 차단 실증 (ARCH-01 B안, PgmSeq 2003569) ────────────────────────
// 마스터 evdm_SPDPOPProcTypeCheck = P1, Item evdm_SPDPOPProcTypeItemCheck = P2 → 둘 다 검증.
describe('ProcTypeService.save — 혼합 저장 차단', () => {
  const M_A = { WorkingTag: 'A', ProcTypeSeq: 0, ProcTypeName: '신규흐름', Remark: '' };
  const M_A2 = { WorkingTag: 'A', ProcTypeSeq: 0, ProcTypeName: '신규흐름2', Remark: '' };
  const M_U = { WorkingTag: 'U', ProcTypeSeq: 285, ProcTypeName: '이름변경', Remark: '' };
  const M_D = { WorkingTag: 'D', ProcTypeSeq: 284, ProcTypeName: '', Remark: '' };
  const D_A = { ...detailA };
  const D_A2 = { ...detailA, ProcNo: 2 };
  const D_U = { ...detailA, WorkingTag: 'U', Serl: 3 };
  const D_D = { ...detailA, WorkingTag: 'D', Serl: 4 };

  function withRealEngine() {
    const probe = makeMetaCrudExecutorProbe();
    const env: Record<string, string> = {
      POP_META_PROCTYPE_WRITE_ENABLED: 'true',
      POP_META_USER_SEQ: '603',
    };
    const svc = new ProcTypeService(
      probe.executor,
      {} as never,
      { get: (k: string) => env[k] } as never,
    );
    return { probe, svc };
  }

  it.each([
    ['마스터 A+U', { master: [M_A, M_U], detail: [], selectedProcTypeSeq: 0 }],
    ['마스터 U+A', { master: [M_U, M_A], detail: [], selectedProcTypeSeq: 0 }],
    ['마스터 A+D', { master: [M_A, M_D], detail: [], selectedProcTypeSeq: 0 }],
    ['Item A+U', { master: [], detail: [D_A, D_U], selectedProcTypeSeq: 285 }],
    ['Item U+A', { master: [], detail: [D_U, D_A], selectedProcTypeSeq: 285 }],
  ])('%s → 400 + DB 무접촉', async (_label, body) => {
    const { probe, svc } = withRealEngine();
    await expect(svc.save(body)).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.save(body)).rejects.toThrow(/ARCH-01/);
    expect(probe.getPoolCalls()).toBe(0);
  });

  it('마스터 A(단일) + Item 혼합 → saveMaster도 실행되지 않는다(원자성)', async () => {
    const { probe, svc } = withRealEngine();
    await expect(
      svc.save({ master: [M_A], detail: [D_U, D_A], selectedProcTypeSeq: 0 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(probe.getPoolCalls()).toBe(0);
  });

  it.each([
    ['마스터 A만', { master: [M_A, M_A2], detail: [], selectedProcTypeSeq: 0 }],
    ['마스터 U만', { master: [M_U], detail: [], selectedProcTypeSeq: 285 }],
    ['Item A만', { master: [], detail: [D_A, D_A2], selectedProcTypeSeq: 285 }],
    ['Item U+D', { master: [], detail: [D_U, D_D], selectedProcTypeSeq: 285 }],
    ['마스터 U + Item A', { master: [M_U], detail: [D_A], selectedProcTypeSeq: 285 }],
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
