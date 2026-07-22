import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { MetaCrudExecutor } from '../../meta-crud/meta-crud.executor';
import { ProcTemplateService } from '../../proc-template/proc-template.service';
import { ProcTemplatePlanService } from '../../proc-template-plan/proc-template-plan.service';
import { HubRepository } from '../hub/hub.repository';
import { TemplateVerRepository } from '../template-ver/template-ver.repository';
import { TemplateVerRow } from '../template-ver/dto/template-ver.dto';
import { StudioService } from './studio.service';

type Row = Record<string, unknown>;

function config(gate: string | undefined): ConfigService {
  return {
    get: (k: string) => (k === 'POP_META_STUDIO_WRITE_ENABLED' ? gate : '603'),
  } as unknown as ConfigService;
}

const MASTER_ROW = { TemplateSeq: 33, ClassSeq: 11, ClassName: 'C', TemplateName: '템플릿A', Remark: 'r' };
const ITEM_ROWS: Row[] = [
  { Serl: 1, ProcTypeSeq: 55, ProcTypeName: 'P1', ProcNo: 10, IsLastProc: '0', ToProcNo: 20 },
  { Serl: 2, ProcTypeSeq: 56, ProcTypeName: 'P2', ProcNo: 20, IsLastProc: '1', ToProcNo: 0 },
];
const SCHEDULE_ROWS: Row[] = [
  {
    TemplatProcNo: '1', ProcTypeSeq: 55, ProcTypeProcNo: '1', ProcSeq: 100, ProcLocSeq: 5,
    WorkStrDay: '1', WorkStrTime: '', WorkEndDay: '2', WorkEndTime: '', WorkerQty: 3,
  },
  { // ProcTypeSeq<=0 → 클론 페이로드에서 제외되어야 함(화면6 silent-drop trap 선반영)
    TemplatProcNo: '2', ProcTypeSeq: 0, ProcTypeProcNo: '1', ProcSeq: 101, ProcLocSeq: 5,
    WorkStrDay: '1', WorkStrTime: '', WorkEndDay: '2', WorkEndTime: '', WorkerQty: 3,
  },
];
const CUR_VER: TemplateVerRow = {
  VerSeq: 1, CompanySeq: 1, TemplateSeq: 33, RootSeq: 30, Version: 1, SourceSeq: null, Status: 'A', RevisionNote: null,
};
const NEW_SEQ = 999;

interface DepOverrides {
  mresOk?: boolean;
  mresRows?: Row[];
  itemSaveOk?: boolean;
  scheduleSaveOk?: boolean;
  curVer?: TemplateVerRow | null;
  tableExists?: boolean;
  insertVerReject?: boolean;
  /** 보상 D체인(execWriteChain saveMaster/D) 자체가 실패하는 케이스 — 원 예외 보존 검증용. */
  compensationDChainReject?: boolean;
  /** 보상 deleteVer 자체가 실패하는 케이스 — 원 예외 보존 검증용. */
  deleteVerReject?: boolean;
}

function makeLogger(): PinoLogger {
  return {
    setContext: jest.fn(),
    debug: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
  } as unknown as PinoLogger;
}

function makeDeps(overrides: DepOverrides = {}) {
  const calls: string[] = [];

  const executor = {
    execQuery: jest.fn(async () => {
      calls.push('execQuery:masterList');
      return [MASTER_ROW] as Row[];
    }),
    execWriteChain: jest.fn(async (_reg: unknown, key: string, rows: readonly Row[]) => {
      const tag = String((rows[0] as Row)?.WorkingTag);
      calls.push(`execWriteChain:${key}:${tag}`);
      if (key === 'saveMaster' && tag === 'A') {
        return {
          ok: overrides.mresOk ?? true,
          rows: overrides.mresRows ?? [{ ...(rows[0] as Row), TemplateSeq: NEW_SEQ }],
        };
      }
      if (key === 'saveMaster' && tag === 'D' && overrides.compensationDChainReject) {
        throw new Error('보상 D체인 실패(원 예외와 무관)');
      }
      return { ok: true, rows: rows as Row[] };
    }),
  } as unknown as MetaCrudExecutor;

  const procTemplateService = {
    detail: jest.fn(async () => {
      calls.push('procTemplateService.detail');
      return ITEM_ROWS;
    }),
    save: jest.fn(async () => {
      calls.push('procTemplateService.save');
      return { ok: overrides.itemSaveOk ?? true, results: {} };
    }),
  } as unknown as ProcTemplateService;

  const procTemplatePlanService = {
    schedule: jest.fn(async () => {
      calls.push('procTemplatePlanService.schedule');
      return SCHEDULE_ROWS;
    }),
    save: jest.fn(async () => {
      calls.push('procTemplatePlanService.save');
      return { ok: overrides.scheduleSaveOk ?? true, result: null };
    }),
  } as unknown as ProcTemplatePlanService;

  const hub = {
    summary: jest.fn(async () => ({ steps: {} as never, usage: [], violations: [] })),
  } as unknown as HubRepository;

  const verRepo = {
    // ④번 가드 테스트(predecessorAction 오류 시 DB 접근 0건)가 실제로 회귀를 잡을 수 있도록
    // tableExists/findByTemplate 호출도 반드시 calls에 기록한다(이전엔 무기록이라 검증이 공허했음).
    tableExists: jest.fn(async () => {
      calls.push('verRepo.tableExists');
      return overrides.tableExists ?? true;
    }),
    findByTemplate: jest.fn(async () => {
      calls.push('verRepo.findByTemplate');
      return overrides.curVer === undefined ? CUR_VER : overrides.curVer;
    }),
    listAll: jest.fn(async () => [] as TemplateVerRow[]),
    insertVer: jest.fn(async () => {
      calls.push('verRepo.insertVer');
      if (overrides.insertVerReject) throw new Error('insertVer 실패');
      return 100;
    }),
    updateStatus: jest.fn(async (_seq: number, status: string) => {
      calls.push(`verRepo.updateStatus:${status}`);
    }),
    deleteVer: jest.fn(async () => {
      calls.push('verRepo.deleteVer');
      if (overrides.deleteVerReject) throw new Error('deleteVer 실패(원 예외와 무관)');
    }),
  } as unknown as TemplateVerRepository;

  const logger = makeLogger();

  return { executor, procTemplateService, procTemplatePlanService, hub, verRepo, logger, calls };
}

function makeService(overrides: DepOverrides, gate: string | undefined = 'true') {
  const deps = makeDeps(overrides);
  const svc = new StudioService(
    deps.executor,
    deps.procTemplateService,
    deps.procTemplatePlanService,
    deps.hub,
    deps.verRepo,
    config(gate),
    deps.logger,
  );
  return { svc, ...deps };
}

describe('StudioService.revise — 게이트/입력 검증', () => {
  it('① 게이트 미개방이면 403, 실행기/서비스 호출 0건', async () => {
    const { svc, calls } = makeService({}, 'false');
    await expect(
      svc.revise(33, { predecessorAction: 'keep' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(calls).toHaveLength(0);
  });

  it('⑤ predecessorAction 누락이면 400, DB 접근 없음(수동 선택 — 기본값 없음)', async () => {
    const { svc, calls } = makeService({});
    await expect(svc.revise(33, {})).rejects.toBeInstanceOf(BadRequestException);
    expect(calls).toHaveLength(0);
  });

  it('⑤ predecessorAction이 keep/retire 외 값이면 400', async () => {
    const { svc, calls } = makeService({});
    await expect(
      svc.revise(33, { predecessorAction: 'delete' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(calls).toHaveLength(0);
  });

  it('DDL 백필 전(tableExists=false)이면 400', async () => {
    const { svc } = makeService({ tableExists: false });
    await expect(
      svc.revise(33, { predecessorAction: 'keep' }),
    ).rejects.toThrow('DDL 백필 필요');
  });

  it('Ver 행이 없으면(findByTemplate null) 404 — DDL 미비가 아니라 대상 부재', async () => {
    const { svc } = makeService({ curVer: null });
    await expect(
      svc.revise(33, { predecessorAction: 'keep' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('StudioService.revise — ③ 순서: saveMaster(A) → Item복제 → insertVer → 스케줄복제', () => {
  it('정확한 순서로 실행되고 각 단계 페이로드가 기대대로 구성된다', async () => {
    const { svc, procTemplateService, procTemplatePlanService, verRepo, calls } = makeService({});

    const result = await svc.revise(33, { predecessorAction: 'keep', note: '수정본' });

    expect(calls).toEqual([
      'verRepo.tableExists',
      'verRepo.findByTemplate',
      'execQuery:masterList',
      'execWriteChain:saveMaster:A',
      'procTemplateService.detail',
      'procTemplateService.save',
      'verRepo.insertVer',
      'procTemplatePlanService.schedule',
      'procTemplatePlanService.save',
    ]);
    expect(result).toEqual({ newTemplateSeq: NEW_SEQ, version: 2 });

    // 마스터 복제 — versionedName 적용 확인
    const savePayload = (procTemplateService.save as jest.Mock).mock.calls[0][0];
    expect(savePayload.selectedTemplateSeq).toBe(NEW_SEQ);
    expect(savePayload.detail).toHaveLength(2);
    expect(savePayload.detail[0]).toMatchObject({ WorkingTag: 'A', Serl: 0, ProcTypeSeq: 55 });

    // 스케줄 복제 — ProcTypeSeq<=0 제외 + TemplateSeq를 newSeq로 치환
    const schedulePayload = (procTemplatePlanService.save as jest.Mock).mock.calls[0][0];
    expect(schedulePayload.rows).toHaveLength(1);
    expect(schedulePayload.rows[0]).toMatchObject({ TemplateSeq: NEW_SEQ, ProcTypeSeq: 55 });

    // Ver INSERT — 구버전+1, sourceSeq=구, status='D'
    const insertVerArg = (verRepo.insertVer as jest.Mock).mock.calls[0][0];
    expect(insertVerArg).toMatchObject({
      templateSeq: NEW_SEQ, rootSeq: 30, version: 2, sourceSeq: 33, status: 'D', note: '수정본',
    });
  });
});

describe('StudioService.revise — ④ 중간 실패 시 보상(계단삭제 + 조건부 deleteVer)', () => {
  it('Item 복제 실패 시 D 계단삭제만 호출 + insertVer/deleteVer 미실행 + 원 예외 전파', async () => {
    const { svc, calls } = makeService({ itemSaveOk: false });
    await expect(svc.revise(33, { predecessorAction: 'keep' })).rejects.toThrow();
    expect(calls).toContain('execWriteChain:saveMaster:D');
    expect(calls).not.toContain('verRepo.insertVer');
    expect(calls).not.toContain('verRepo.deleteVer');
  });

  it('insertVer 실패 시 D 계단삭제만 호출 + deleteVer는 미실행(삽입된 행이 없음)', async () => {
    const { svc, calls } = makeService({ insertVerReject: true });
    await expect(svc.revise(33, { predecessorAction: 'keep' })).rejects.toThrow();
    expect(calls).toContain('execWriteChain:saveMaster:D');
    expect(calls).not.toContain('verRepo.deleteVer');
  });

  it('스케줄 복제 실패 시(insertVer는 이미 성공) D 계단삭제 + deleteVer 둘 다 호출', async () => {
    const { svc, calls, verRepo } = makeService({ scheduleSaveOk: false });
    await expect(svc.revise(33, { predecessorAction: 'keep' })).rejects.toThrow();
    expect(calls).toContain('verRepo.insertVer');
    expect(calls).toContain('execWriteChain:saveMaster:D');
    expect(calls).toContain('verRepo.deleteVer');
    expect(verRepo.deleteVer).toHaveBeenCalledWith(NEW_SEQ);
  });

  it('마스터 복제 자체가 실패하면 보상삭제 없이(신규 TemplateSeq 미확보) 즉시 실패', async () => {
    const { svc, calls } = makeService({ mresOk: false });
    await expect(svc.revise(33, { predecessorAction: 'keep' })).rejects.toBeInstanceOf(BadRequestException);
    expect(calls.filter((c) => c.startsWith('execWriteChain:saveMaster'))).toHaveLength(1);
  });

  it('보상(D 계단삭제) 자체가 실패해도 원 예외가 그대로 전파된다(보상 오류로 치환되지 않음)', async () => {
    const { svc, calls, logger } = makeService({
      itemSaveOk: false,
      compensationDChainReject: true,
    });
    await expect(svc.revise(33, { predecessorAction: 'keep' })).rejects.toMatchObject({
      message: expect.stringContaining('Item 복제 실패'),
    });
    // 보상 시도는 실제로 일어났다(호출 자체는 기록됨) — 다만 그 실패가 원 예외를 가리지 않는다.
    expect(calls).toContain('execWriteChain:saveMaster:D');
    expect(logger.error).toHaveBeenCalled();
  });

  it('보상(deleteVer) 자체가 실패해도 원 예외가 그대로 전파된다', async () => {
    const { svc, calls, logger } = makeService({
      scheduleSaveOk: false,
      deleteVerReject: true,
    });
    await expect(svc.revise(33, { predecessorAction: 'keep' })).rejects.toMatchObject({
      message: expect.stringContaining('스케줄 복제 실패'),
    });
    expect(calls).toContain('verRepo.deleteVer');
    expect(logger.error).toHaveBeenCalled();
  });
});

describe('StudioService.revise — ⑤ predecessorAction 수동 선택', () => {
  it("'retire'면 구버전 updateStatus('R')을 insertVer 이후에 호출", async () => {
    const { svc, calls } = makeService({});
    await svc.revise(33, { predecessorAction: 'retire' });
    expect(calls.indexOf('verRepo.insertVer')).toBeLessThan(calls.indexOf('verRepo.updateStatus:R'));
  });

  it("'keep'이면 updateStatus 미호출", async () => {
    const { svc, calls } = makeService({});
    await svc.revise(33, { predecessorAction: 'keep' });
    expect(calls.some((c) => c.startsWith('verRepo.updateStatus'))).toBe(false);
  });
});

describe('StudioService.activate — 검증 게이트', () => {
  it('게이트 미개방이면 403', async () => {
    const { svc } = makeService({}, 'false');
    await expect(svc.activate(33)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('R1/R2 위반이 있으면 400 + violations 포함, updateStatus 미호출', async () => {
    // ITEM_ROWS는 유효 체인이지만 스케줄 WorkerQty를 음수로 오버라이드해 위반을 유발
    const deps = makeDeps({});
    (deps.procTemplatePlanService.schedule as jest.Mock).mockResolvedValue([
      { ...SCHEDULE_ROWS[0], WorkerQty: -1 },
    ]);
    const svc = new StudioService(
      deps.executor, deps.procTemplateService, deps.procTemplatePlanService,
      deps.hub, deps.verRepo, config('true'), deps.logger,
    );

    await expect(svc.activate(33)).rejects.toMatchObject({
      response: expect.objectContaining({ violations: expect.arrayContaining([expect.objectContaining({ rule: 'R2' })]) }),
    });
    expect(deps.verRepo.updateStatus).not.toHaveBeenCalled();
  });

  it('위반이 없으면 updateStatus(A) 호출', async () => {
    const { svc, verRepo } = makeService({});
    // ITEM_ROWS(정상 체인) + SCHEDULE_ROWS[0](유효) — ProcTypeSeq<=0 행은 validateSchedule 대상에서도 제외되어야 정상 케이스
    await svc.activate(33);
    expect(verRepo.updateStatus).toHaveBeenCalledWith(33, 'A', 603);
  });

  it('DDL 백필 전이면 400', async () => {
    const { svc } = makeService({ tableExists: false });
    await expect(svc.activate(33)).rejects.toThrow('DDL 백필 필요');
  });
});

describe('StudioService.templates — DDL 백필 게이트', () => {
  it('tableExists=false면 400 (허브/Ver 조회 미실행)', async () => {
    const { svc, hub, verRepo } = makeService({ tableExists: false });
    await expect(svc.templates()).rejects.toThrow('DDL 백필 필요');
    expect(hub.summary).not.toHaveBeenCalled();
    expect(verRepo.listAll).not.toHaveBeenCalled();
  });

  it('RootSeq 기준으로 그룹핑하고 Version DESC로 정렬한다', async () => {
    const deps = makeDeps({});
    (deps.hub.summary as jest.Mock).mockResolvedValue({
      steps: {},
      violations: [],
      usage: [
        { templateSeq: 33, templateName: '템플릿A', planCount: 5, startedPlanCount: 2 },
        { templateSeq: 999, templateName: '템플릿A [v2]', planCount: 0, startedPlanCount: 0 },
      ],
    });
    (deps.verRepo.listAll as jest.Mock).mockResolvedValue([
      { VerSeq: 1, CompanySeq: 1, TemplateSeq: 33, RootSeq: 30, Version: 1, SourceSeq: null, Status: 'R', RevisionNote: null },
      { VerSeq: 2, CompanySeq: 1, TemplateSeq: 999, RootSeq: 30, Version: 2, SourceSeq: 33, Status: 'D', RevisionNote: null },
    ]);
    const svc = new StudioService(
      deps.executor, deps.procTemplateService, deps.procTemplatePlanService,
      deps.hub, deps.verRepo, config('true'), deps.logger,
    );

    const result = await svc.templates();

    expect(result).toHaveLength(1);
    expect(result[0].rootSeq).toBe(30);
    expect(result[0].latestVersion).toBe(2);
    expect(result[0].versions.map((v) => v.version)).toEqual([2, 1]);
  });
});
