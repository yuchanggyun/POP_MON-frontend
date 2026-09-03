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

// H-1(리뷰): 스튜디오 쓰기 경로는 자신의 게이트 + 화면5(ProcTemplate)·화면6(TemplatePlan) 게이트까지
// 3개 전부가 열려야 한다. 기존 config(gate)는 STUDIO 게이트만 제어했으므로, 이후로는 gate 값을
// 3개 게이트 전부에 동일하게 적용한다(기존 happy-path 테스트는 gate='true'로 3개 전부 open 유지,
// 게이트 미개방 테스트는 gate='false'로 3개 전부 close — 회귀 없음). 게이트별 개별 제어가 필요한
// H-1 세부 테스트는 아래 envConfig()를 별도로 사용한다.
const GATE_KEYS = {
  studio: 'POP_META_STUDIO_WRITE_ENABLED',
  procTemplate: 'POP_META_PROCTEMPLATE_WRITE_ENABLED',
  templatePlan: 'POP_META_TEMPLATEPLAN_WRITE_ENABLED',
} as const;

function config(gate: string | undefined): ConfigService {
  return {
    get: (k: string) =>
      k === GATE_KEYS.studio || k === GATE_KEYS.procTemplate || k === GATE_KEYS.templatePlan
        ? gate
        : '603',
  } as unknown as ConfigService;
}

function envConfig(env: Record<string, string | undefined>): ConfigService {
  return {
    get: (k: string) => (k === 'POP_META_USER_SEQ' ? '603' : env[k]),
  } as unknown as ConfigService;
}

const MASTER_ROW = { TemplateSeq: 33, ClassSeq: 11, ClassName: 'C', TemplateName: '템플릿A', Remark: 'r' };
// [2026-07-22] 최종행(IsLastProc='1')은 자기참조(ToProcNo=ProcNo)가 종단 정상 컨벤션(실측 근거) — R1 위반 없음.
const ITEM_ROWS: Row[] = [
  { Serl: 1, ProcTypeSeq: 55, ProcTypeName: 'P1', ProcNo: 10, IsLastProc: '0', ToProcNo: 20 },
  { Serl: 2, ProcTypeSeq: 56, ProcTypeName: 'P2', ProcNo: 20, IsLastProc: '1', ToProcNo: 20 },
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
  /** H-2: RootSeq 계보 조회 결과 — 기본값은 [CUR_VER](= 단일 버전, 항상 최신). */
  lineage?: TemplateVerRow[];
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
    findLineage: jest.fn(async () => {
      calls.push('verRepo.findLineage');
      return overrides.lineage ?? [CUR_VER];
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

/** H-1 세부 테스트 전용 — 3게이트를 개별 제어하기 위해 config(gate) 대신 env map을 직접 주입한다. */
function makeServiceWithEnv(overrides: DepOverrides, env: Record<string, string | undefined>) {
  const deps = makeDeps(overrides);
  const svc = new StudioService(
    deps.executor,
    deps.procTemplateService,
    deps.procTemplatePlanService,
    deps.hub,
    deps.verRepo,
    envConfig(env),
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

describe('StudioService.assertWriteEnabled — H-1: 3게이트 전부 필요(화면5/6 우회 방지)', () => {
  const ALL_ON: Record<string, string> = {
    [GATE_KEYS.studio]: 'true',
    [GATE_KEYS.procTemplate]: 'true',
    [GATE_KEYS.templatePlan]: 'true',
  };

  it('STUDIO 게이트만 누락이면 403 + 메시지에 STUDIO 게이트명 명시, DB 접근 0건', async () => {
    const { svc, calls } = makeServiceWithEnv(
      {},
      { ...ALL_ON, [GATE_KEYS.studio]: 'false' },
    );
    await expect(svc.revise(33, { predecessorAction: 'keep' })).rejects.toMatchObject({
      message: expect.stringContaining(GATE_KEYS.studio),
    });
    expect(calls).toHaveLength(0);
  });

  it('화면5(PROCTEMPLATE) 게이트만 누락이면 403 + 메시지에 해당 게이트명 명시, DB 접근 0건', async () => {
    const { svc, calls } = makeServiceWithEnv(
      {},
      { ...ALL_ON, [GATE_KEYS.procTemplate]: 'false' },
    );
    await expect(svc.revise(33, { predecessorAction: 'keep' })).rejects.toMatchObject({
      message: expect.stringContaining(GATE_KEYS.procTemplate),
    });
    expect(calls).toHaveLength(0);
  });

  it('화면6(TEMPLATEPLAN) 게이트만 누락이면 403 + 메시지에 해당 게이트명 명시, DB 접근 0건', async () => {
    const { svc, calls } = makeServiceWithEnv(
      {},
      { ...ALL_ON, [GATE_KEYS.templatePlan]: 'false' },
    );
    await expect(svc.revise(33, { predecessorAction: 'keep' })).rejects.toMatchObject({
      message: expect.stringContaining(GATE_KEYS.templatePlan),
    });
    expect(calls).toHaveLength(0);
  });

  it('3게이트 모두 누락이면 403 메시지에 3개 이름이 모두 포함된다', async () => {
    const { svc } = makeServiceWithEnv({}, {});
    await expect(svc.revise(33, { predecessorAction: 'keep' })).rejects.toMatchObject({
      message: expect.stringMatching(
        new RegExp(
          `${GATE_KEYS.studio}.*${GATE_KEYS.procTemplate}.*${GATE_KEYS.templatePlan}`,
        ),
      ),
    });
  });

  it('3게이트 전부 열리면 정상 진행(DB 접근 발생)', async () => {
    const { svc, calls } = makeServiceWithEnv({}, ALL_ON);
    await svc.revise(33, { predecessorAction: 'keep' });
    expect(calls.length).toBeGreaterThan(0);
  });

  it('activate()도 동일하게 3게이트를 요구한다(화면5 게이트 누락 → 403, DB 접근 0건)', async () => {
    const { svc, calls } = makeServiceWithEnv(
      {},
      { ...ALL_ON, [GATE_KEYS.procTemplate]: 'false' },
    );
    await expect(svc.activate(33)).rejects.toMatchObject({
      message: expect.stringContaining(GATE_KEYS.procTemplate),
    });
    expect(calls).toHaveLength(0);
  });
});

describe('StudioService.revise — H-2: 최신 버전에서만 개정 가능(UQ 위반 masked 500 방지)', () => {
  it('cur가 계보 최신이 아니면 400 + 메시지에 최신 버전 번호, 이후 단계(masterList 이하) 미실행', async () => {
    const { svc, calls } = makeService({
      curVer: { ...CUR_VER, Version: 1 },
      lineage: [
        { ...CUR_VER, VerSeq: 2, TemplateSeq: 999, Version: 2 },
        { ...CUR_VER, VerSeq: 1, TemplateSeq: 33, Version: 1 },
      ],
    });
    await expect(svc.revise(33, { predecessorAction: 'keep' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(svc.revise(33, { predecessorAction: 'keep' })).rejects.toThrow(
      /최신 버전\(v2\)에서만/,
    );
    expect(calls).not.toContain('execQuery:masterList');
    expect(calls).not.toContain('execWriteChain:saveMaster:A');
  });

  it('cur가 계보 최신이면(단일 버전 포함) 정상 진행 — version = 최신+1(무회귀)', async () => {
    const { svc } = makeService({
      curVer: { ...CUR_VER, Version: 1 },
      lineage: [{ ...CUR_VER, VerSeq: 1, TemplateSeq: 33, Version: 1 }],
    });
    const result = await svc.revise(33, { predecessorAction: 'keep' });
    expect(result.version).toBe(2);
  });
});

describe('StudioService.revise — ③ 순서: saveMaster(A) → Item복제 → insertVer → 스케줄복제', () => {
  it('정확한 순서로 실행되고 각 단계 페이로드가 기대대로 구성된다', async () => {
    const { svc, procTemplateService, procTemplatePlanService, verRepo, calls } = makeService({});

    const result = await svc.revise(33, { predecessorAction: 'keep', note: '수정본' });

    expect(calls).toEqual([
      'verRepo.tableExists',
      'verRepo.findByTemplate',
      'verRepo.findLineage',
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

describe('StudioService.clone — 게이트/입력 검증', () => {
  it('게이트 미개방이면 403, DB 접근 0건', async () => {
    const { svc, calls } = makeService({}, 'false');
    await expect(svc.clone(33, { templateName: '복제본' })).rejects.toBeInstanceOf(ForbiddenException);
    expect(calls).toEqual([]);
  });

  it.each([
    ['누락', {}],
    ['공백', { templateName: '   ' }],
    ['101자', { templateName: 'a'.repeat(101) }],
    ['note 401자', { templateName: '복제본', note: 'n'.repeat(401) }],
  ])('templateName/note 검증 실패(%s) → 400, DB 접근 0건', async (_n, body) => {
    const { svc, calls } = makeService({});
    await expect(svc.clone(33, body)).rejects.toBeInstanceOf(BadRequestException);
    expect(calls).toEqual([]);
  });

  it('DDL 백필 전(tableExists=false)이면 400', async () => {
    const { svc } = makeService({ tableExists: false });
    await expect(svc.clone(33, { templateName: '복제본' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('Ver 행이 없으면 404', async () => {
    const { svc } = makeService({ curVer: null });
    await expect(svc.clone(33, { templateName: '복제본' })).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('StudioService.clone — 순서·페이로드·개정과의 차이', () => {
  it('saveMaster(A, 입력명·원본 Class/Remark) → Item → insertVer(rootSeq=newSeq, v1, D) → 스케줄; findLineage·updateStatus 미호출', async () => {
    const { svc, executor, verRepo, calls } = makeService({});
    const result = await svc.clone(33, { templateName: ' 복제본 ', note: '사유' });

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
    expect(result).toEqual({ newTemplateSeq: NEW_SEQ, version: 1 });

    const masterRows = (executor.execWriteChain as jest.Mock).mock.calls[0][2];
    expect(masterRows[0]).toMatchObject({
      WorkingTag: 'A', TemplateSeq: 0, ClassSeq: 11, ClassName: 'C', TemplateName: '복제본', Remark: 'r',
    });
    expect((verRepo.insertVer as jest.Mock).mock.calls[0][0]).toMatchObject({
      templateSeq: NEW_SEQ, rootSeq: NEW_SEQ, version: 1, sourceSeq: 33, status: 'D', note: '사유',
    });
  });

  it('비최신 버전(v1, 계보 최신 v2)에서도 복제는 성공한다(개정 H-2 제약 없음)', async () => {
    const { svc } = makeService({
      lineage: [{ ...CUR_VER, TemplateSeq: 34, Version: 2 }, CUR_VER],
    });
    await expect(svc.clone(33, { templateName: '복제본' })).resolves.toEqual({
      newTemplateSeq: NEW_SEQ, version: 1,
    });
  });

  it('스케줄 복제 실패 시 D 계단삭제 + deleteVer 보상 후 원 예외 전파', async () => {
    const { svc, calls, verRepo } = makeService({ scheduleSaveOk: false });
    await expect(svc.clone(33, { templateName: '복제본' })).rejects.toMatchObject({
      message: expect.stringContaining('스케줄 복제 실패'),
    });
    expect(calls).toContain('execWriteChain:saveMaster:D');
    expect(verRepo.deleteVer).toHaveBeenCalledWith(NEW_SEQ);
  });

  it('마스터 복제 거부(Check SP 이름 중복 등, mres.ok=false)면 보상 없이 400', async () => {
    const { svc, calls } = makeService({ mresOk: false });
    await expect(svc.clone(33, { templateName: '복제본' })).rejects.toBeInstanceOf(BadRequestException);
    expect(calls.filter((c) => c.startsWith('execWriteChain:saveMaster'))).toHaveLength(1);
  });
});
