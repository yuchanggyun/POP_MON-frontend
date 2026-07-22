import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { TemplateVerRepository } from '../template-ver/template-ver.repository';
import { classifySteps } from './apply-classifier';
import { deriveBaseDate, shiftDates } from './apply-date';
import { ApplyRepository } from './apply.repository';
import { ApplyService } from './apply.service';
import { PlanStepRow, TemplateScheduleRow, TemplateStepRow } from './dto/apply.dto';
import { BASEDATE_FIXTURE_PLANS } from './fixtures/basedate-plans';

// ─────────────────────────────────────────────────────────────────────────────
// 순수 함수: 날짜 포팅 (AllSave 주말밀기)
// ─────────────────────────────────────────────────────────────────────────────

describe('apply-date: AllSave 주말밀기 커서 포팅', () => {
  it('.206 캡처 픽스처 ≥20계획 전 스텝에서 SrtDate/EndDate가 공식과 일치한다', () => {
    expect(BASEDATE_FIXTURE_PLANS.length).toBeGreaterThanOrEqual(20);
    for (const plan of BASEDATE_FIXTURE_PLANS) {
      const base = deriveBaseDate(
        plan.steps.map((s) => ({ srtDate: s.SrtDate, workStrDay: Number(s.WorkStrDay) })),
      );
      const out = shiftDates(
        base,
        plan.steps.map((s) => ({ strDay: Number(s.WorkStrDay), endDay: Number(s.WorkEndDay) })),
      );
      out.forEach((o, i) => {
        const tag = `${plan.popProcSeq}/${plan.prodPlanSeq}#${i}`;
        expect(`${tag} ${o.srtDate}~${o.endDate}`).toBe(
          `${tag} ${plan.steps[i].SrtDate}~${plan.steps[i].EndDate}`,
        );
      });
    }
  });

  it('주말밀기: 수요일(20260701) 시작 5일차까지 → 금요일 이후 +2 (토·일 건너뜀)', () => {
    const out = shiftDates(
      '20260701',
      [1, 2, 3, 4, 5].map((d) => ({ strDay: d, endDay: d })),
    );
    expect(out.map((o) => o.srtDate)).toEqual([
      '20260701', '20260702', '20260703', '20260706', '20260707',
    ]);
  });

  it('deriveBaseDate: MIN(SrtDate) − (MIN(WorkStrDay)−1)', () => {
    expect(
      deriveBaseDate([
        { srtDate: '20260708', workStrDay: 3 },
        { srtDate: '20260709', workStrDay: 4 },
      ]),
    ).toBe('20260706');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 순수 함수: 분류기
// ─────────────────────────────────────────────────────────────────────────────

interface CurIn {
  poPProcSerl: number;
  templatProcNo: string;
  procTypeSeq: number;
  procTypeProcNo: string;
  procSeq: number;
  started: boolean;
}
const cur = (
  serl: number, tpn: string, pt: number, ptpn: string, proc: number, started = false,
): CurIn => ({
  poPProcSerl: serl, templatProcNo: tpn, procTypeSeq: pt, procTypeProcNo: ptpn,
  procSeq: proc, started,
});
const nxt = (tpn: string, pt: number, ptpn: string, proc: number) => ({
  templatProcNo: tpn, procTypeSeq: pt, procTypeProcNo: ptpn, procSeq: proc,
});

describe('apply-classifier: keep/replace/add/drop', () => {
  it('다중 Serl 4키 그룹에 실적 1건이면 그룹 전체 keep(보수 규칙) — 새쪽 동일 키는 삽입 억제', () => {
    const current = [
      cur(1, '1', 200, '1', 300, true),
      cur(2, '1', 200, '1', 300, false), // 같은 (ProcTypeSeq,ProcSeq) 그룹 — 실적은 serl1에만
    ];
    const next = [nxt('1', 200, '1', 300)];
    const c = classifySteps(current, next);
    expect(c.keep.map((r) => r.poPProcSerl).sort()).toEqual([1, 2]);
    expect(c.replace).toHaveLength(0);
    expect(c.add).toHaveLength(0);
    expect(c.drop).toHaveLength(0);
    expect(c.deleteRows).toHaveLength(0);
    expect(c.insertSteps).toHaveLength(0); // 시작 그룹의 키는 새 행 삽입 금지(중복 방지)
  });

  it('매칭+미시작 → replace, 새쪽만 → add, 구쪽만+미시작 → drop', () => {
    const current = [
      cur(1, '1', 200, '1', 300, true), // keep
      cur(2, '2', 201, '1', 301, false), // replace (매칭)
      cur(3, '3', 202, '1', 302, false), // drop (새쪽에 없음)
    ];
    const next = [
      nxt('1', 200, '1', 300), // 시작 그룹 키 → 억제
      nxt('2', 201, '1', 301), // replace 짝
      nxt('4', 203, '1', 303), // add
    ];
    const c = classifySteps(current, next);
    expect(c.keep.map((r) => r.poPProcSerl)).toEqual([1]);
    expect(c.replace).toHaveLength(1);
    expect(c.replace[0].current.map((r) => r.poPProcSerl)).toEqual([2]);
    expect(c.add.map((n) => n.templatProcNo)).toEqual(['4']);
    expect(c.drop.map((r) => r.poPProcSerl)).toEqual([3]);
    expect(c.deleteRows.map((r) => r.poPProcSerl).sort()).toEqual([2, 3]);
    expect(c.insertSteps.map((n) => n.templatProcNo)).toEqual(['2', '4']);
  });

  it('insertSteps는 템플릿 숫자 순서(TemplatProcNo→ProcTypeProcNo) 정렬', () => {
    const c = classifySteps(
      [],
      [nxt('10', 2, '1', 2), nxt('2', 1, '2', 1), nxt('2', 1, '1', 1)],
    );
    expect(c.insertSteps.map((n) => `${n.templatProcNo}/${n.procTypeProcNo}`)).toEqual([
      '2/1', '2/2', '10/1',
    ]);
  });

  it('새 템플릿에 동일 식별키 중복이 있으면 예외(모호한 매칭 금지)', () => {
    expect(() =>
      classifySteps([], [nxt('1', 200, '1', 300), nxt('1', 200, '1', 300)]),
    ).toThrow();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 서비스 (repo 전면 mock)
// ─────────────────────────────────────────────────────────────────────────────

const DTO = { prodPlanSeq: 100, popProcSeq: 10, toTemplateSeq: 50 };

const planRow = (
  serl: number, tpn: string, pt: number, ptpn: string, proc: number,
  srt: string, end: string, oldWsd: string | null, started: 0 | 1,
): PlanStepRow => ({
  PoPProcSerl: serl,
  TemplateSeq: 40,
  TemplatProcNo: tpn,
  TemplatToProcNo: null,
  ProcTypeSeq: pt,
  ProcTypeProcNo: ptpn,
  ProcTypeToProcNo: null,
  ProcSeq: proc,
  ProcLocSeq: 5,
  SrtDate: srt,
  SrtTime: '0800',
  EndDate: end,
  EndTime: '1700',
  ItemClassSeq: 1,
  ModelSeq: 2,
  SerialNo: 'SN-1',
  WorkOrderSeq: null,
  ProcName: `공정${proc}`,
  OldWorkStrDay: oldWsd,
  Started: started,
});

const schedRow = (
  tpn: string, pt: number, ptpn: string, proc: number, wsd: string, wed: string,
): TemplateScheduleRow => ({
  TemplatProcNo: tpn, ProcTypeSeq: pt, ProcTypeProcNo: ptpn, ProcSeq: proc,
  WorkStrDay: wsd, WorkEndDay: wed, WorkerQty: 1,
});

const tplRow = (
  tpn: string, pt: number, ptpn: string, proc: number, wsd: string, wed: string,
): TemplateStepRow => ({
  TemplatProcNo: tpn, TemplatToProcNo: null, ProcTypeSeq: pt, ProcTypeProcNo: ptpn,
  ProcTypeToProcNo: null, ProcSeq: proc, ProcLocSeq: 7, ProcName: `공정${proc}`,
  WorkStrDay: wsd, WorkStrTime: '0800', WorkEndDay: wed, WorkEndTime: '1700',
});

// 기본 시나리오: serl1 시작(keep), serl2 매칭(replace), serl3 탈락(drop), 새 키 '4'(add)
// base = 20260706(월) → 금요일 경계 없음 → 일자 산술 그대로
const CURRENT: PlanStepRow[] = [
  planRow(1, '1', 200, '1', 300, '20260706', '20260706', '1', 1),
  planRow(2, '2', 201, '1', 301, '20260707', '20260707', '2', 0),
  planRow(3, '3', 202, '1', 302, '20260708', '20260708', '3', 0),
];
const SCHEDULE: TemplateScheduleRow[] = [
  schedRow('1', 200, '1', 300, '1', '1'),
  schedRow('2', 201, '1', 301, '2', '2'),
  schedRow('4', 203, '1', 303, '4', '4'),
];
const TEMPLATE: TemplateStepRow[] = [
  tplRow('1', 200, '1', 300, '1', '1'),
  tplRow('2', 201, '1', 301, '2', '2'),
  tplRow('4', 203, '1', 303, '4', '4'),
];

interface Mocks {
  service: ApplyService;
  repo: jest.Mocked<ApplyRepository>;
  verRepo: jest.Mocked<TemplateVerRepository>;
  tx: { begin: jest.Mock; commit: jest.Mock; rollback: jest.Mock };
}

function makeService(env: Record<string, string> = {}): Mocks {
  const tx = { begin: jest.fn(), commit: jest.fn(), rollback: jest.fn() };
  const repo = {
    loadPlanSteps: jest.fn().mockResolvedValue(CURRENT.map((r) => ({ ...r }))),
    loadTemplateSchedule: jest.fn().mockResolvedValue(SCHEDULE.map((r) => ({ ...r }))),
    loadNewTemplateSteps: jest.fn().mockResolvedValue(TEMPLATE.map((r) => ({ ...r }))),
    loadTargets: jest.fn().mockResolvedValue([]),
    beginTransaction: jest.fn().mockReturnValue(tx),
    deletePlanRows: jest.fn().mockResolvedValue(2),
    insertPlanRows: jest.fn().mockResolvedValue(2),
    nextChangeSeq: jest.fn().mockResolvedValue(1686),
    insertChangeRows: jest.fn().mockResolvedValue(2),
    loadPlanKeyRows: jest.fn().mockResolvedValue([
      { PoPProcSerl: 1, TemplateSeq: 40, SrtDate: '20260706', EndDate: '20260706' },
      { PoPProcSerl: 4, TemplateSeq: 50, SrtDate: '20260707', EndDate: '20260707' },
      { PoPProcSerl: 5, TemplateSeq: 50, SrtDate: '20260709', EndDate: '20260709' },
    ]),
    latestApplySeq: jest.fn().mockResolvedValue(77),
  } as unknown as jest.Mocked<ApplyRepository>;
  const verRepo = {
    tableExists: jest.fn().mockResolvedValue(true),
    findByTemplate: jest.fn().mockImplementation((seq: number) =>
      Promise.resolve(
        seq === 50
          ? { VerSeq: 2, CompanySeq: 1, TemplateSeq: 50, RootSeq: 40, Version: 2, SourceSeq: 40, Status: 'A', RevisionNote: null }
          : { VerSeq: 1, CompanySeq: 1, TemplateSeq: 40, RootSeq: 40, Version: 1, SourceSeq: null, Status: 'A', RevisionNote: null },
      ),
    ),
    insertApply: jest.fn().mockResolvedValue(undefined),
  } as unknown as jest.Mocked<TemplateVerRepository>;
  const config = { get: (k: string) => env[k] } as unknown as ConfigService;
  const logger = {
    setContext: jest.fn(), debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn(),
  } as unknown as PinoLogger;
  const service = new ApplyService(repo, verRepo, config, logger);
  return { service, repo, verRepo, tx };
}

const GATE_ON = { POP_META_APPLY_WRITE_ENABLED: 'true' };

describe('ApplyService.preview', () => {
  it('kept/replaced/added/dropped 및 날짜를 계산한다 (kept+replaced+dropped = 현행 스텝 수)', async () => {
    const { service } = makeService();
    const p = await service.preview(DTO);
    expect(p.baseDate).toBe('20260706');
    expect(p.fromTemplateSeq).toBe(40);
    expect(p.toTemplateSeq).toBe(50);
    expect(p.kept).toBe(1);
    expect(p.replaced).toBe(1);
    expect(p.added).toBe(1);
    expect(p.dropped).toBe(1);
    expect(p.kept + p.replaced + p.dropped).toBe(CURRENT.length);
    const add = p.steps.find((s) => s.kind === 'add');
    expect(add?.newSrtDate).toBe('20260709');
    const rep = p.steps.find((s) => s.kind === 'replace');
    expect(rep?.oldSrtDate).toBe('20260707');
    expect(rep?.newSrtDate).toBe('20260707');
  });

  it('새 템플릿 WorkStrDay 오염값(비숫자/빈값)이면 400 — 추정 변환 금지, 위반 행 목록 포함', async () => {
    const { service, repo } = makeService();
    repo.loadTemplateSchedule.mockResolvedValue([
      schedRow('1', 200, '1', 300, '삼', '3'),
      schedRow('2', 201, '1', 301, '', ''),
    ]);
    await expect(service.preview(DTO)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('현행 스텝이 전부 시작(미시작 0)이면 400', async () => {
    const { service, repo } = makeService();
    repo.loadPlanSteps.mockResolvedValue([
      planRow(1, '1', 200, '1', 300, '20260706', '20260706', '1', 1),
    ]);
    await expect(service.preview(DTO)).rejects.toBeInstanceOf(BadRequestException);
  });

  // I-1: 45/45 실측 검증은 "전 행 조인 성립" 계획만 커버 — 부분조인(일부만 구템플릿과
  // 조인 실패)이면 MIN(WorkStrDay)가 소실행에 의해 오판될 수 있어 기준일 역산 자체를 거부해야 한다.
  it('구템플릿 조인 소실 행이 1건이라도 있으면(부분조인) 400 — 소실 행수를 메시지에 명시', async () => {
    const { service, repo } = makeService();
    repo.loadPlanSteps.mockResolvedValue(
      CURRENT.map((r, i) => (i === 1 ? { ...r, OldWorkStrDay: null } : { ...r })),
    );
    await expect(service.preview(DTO)).rejects.toThrow(/조인 소실 행 1건/);
  });

  it('전 행이 구템플릿과 조인되면(전조인) 정상적으로 기준일을 도출한다', async () => {
    // CURRENT는 전 행 OldWorkStrDay 세팅 — 위 preview 기본 케이스가 이미 이 경로를 검증하지만,
    // I-1 가드 추가 후 회귀가 없음을 명시적으로 재확인한다.
    const { service } = makeService();
    const p = await service.preview(DTO);
    expect(p.baseDate).toBe('20260706');
  });

  // Task9 통합검증 발견 결함: 계획행 SrtDate가 'yyyyMMdd'(8자리 숫자)가 아니면
  // deriveBaseDate→toUtc가 plain Error를 던져 전역 필터가 500(메시지 마스킹)으로 노출한다
  // (실계획 848/551310). I-1과 동일한 가드 영역에서 500이 아닌 400으로 선차단해야 한다.
  it('계획행 SrtDate가 8자리(yyyyMMdd)가 아니면(빈값/공백/오염) 400 — 500 노출 결함 봉합, 소실 행수 명시', async () => {
    const { service, repo } = makeService();
    repo.loadPlanSteps.mockResolvedValue(
      CURRENT.map((r, i) => (i === 0 ? { ...r, SrtDate: '' } : { ...r })),
    );
    await expect(service.preview(DTO)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.preview(DTO)).rejects.toThrow(/SrtDate 비정상 행 1건/);
  });

  it('전 행 SrtDate가 정상(8자리)이면 신규 가드에 걸리지 않는다(무회귀)', async () => {
    const { service } = makeService();
    const p = await service.preview(DTO);
    expect(p.baseDate).toBe('20260706');
    expect(p.kept).toBe(1);
  });

  // M-A(리뷰): 예전 가드(DIGITS_RE=/^[0-9]+$/)는 '0'을 숫자로 통과시켜, OldWorkStrDay='0'인
  // 옛 템플릿 조인행이 deriveBaseDate까지 흘러가 plain Error → 마스킹된 500으로 노출됐다.
  // R2(template-rules.ts DAY_OFFSET_RE)와 동형으로 '0'을 미조인(unjoined) 취급해 400으로 선차단해야 한다.
  it("구템플릿 조인 OldWorkStrDay='0'(옛 템플릿 데이터)이면 미조인 취급 400 — 500 마스킹 결함 봉합", async () => {
    const { service, repo } = makeService();
    repo.loadPlanSteps.mockResolvedValue(
      CURRENT.map((r, i) => (i === 0 ? { ...r, OldWorkStrDay: '0' } : { ...r })),
    );
    await expect(service.preview(DTO)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.preview(DTO)).rejects.toThrow(/조인 소실 행 1건/);
  });
});

describe('ApplyService.execute — 게이트/가드', () => {
  it('게이트 OFF: 어떤 DB 접근도 없이 403', async () => {
    const { service, repo, verRepo } = makeService({});
    await expect(service.execute(DTO)).rejects.toBeInstanceOf(ForbiddenException);
    expect(repo.loadPlanSteps).not.toHaveBeenCalled();
    expect(repo.beginTransaction).not.toHaveBeenCalled();
    expect(verRepo.findByTemplate).not.toHaveBeenCalled();
  });

  it('대상 템플릿이 활성(A) Ver가 아니면 400', async () => {
    const { service, verRepo, repo } = makeService(GATE_ON);
    verRepo.findByTemplate.mockResolvedValue(null);
    await expect(service.execute(DTO)).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.beginTransaction).not.toHaveBeenCalled();
  });

  it('실행 시점 재분류가 미리보기와 다르면 409 + 롤백, DELETE 미호출', async () => {
    const { service, repo, tx } = makeService(GATE_ON);
    // 1차(사전)는 기본, 2차(tx 내부)는 serl2가 시작됨으로 변한 상태
    repo.loadPlanSteps
      .mockResolvedValueOnce(CURRENT.map((r) => ({ ...r })))
      .mockResolvedValueOnce(
        CURRENT.map((r) => ({ ...r, Started: (r.PoPProcSerl === 2 ? 1 : r.Started) as 0 | 1 })),
      );
    await expect(service.execute(DTO)).rejects.toBeInstanceOf(ConflictException);
    expect(tx.rollback).toHaveBeenCalled();
    expect(tx.commit).not.toHaveBeenCalled();
    expect(repo.deletePlanRows).not.toHaveBeenCalled();
  });

  it('삭제 대상에 시작 스텝이 있으면(방어선) 전체 거부 + 롤백', async () => {
    const { service, repo, tx } = makeService(GATE_ON);
    const real = (service as unknown as { buildPreview: (d: unknown, t?: unknown) => Promise<unknown> })
      .buildPreview.bind(service);
    const ctx = (await real(DTO)) as {
      cls: { deleteRows: { started: boolean }[] };
    };
    // tx 내부 재분류 결과를 조작: 미리보기는 동일하지만 delete-set에 시작 행이 끼어든 상태
    const crafted = JSON.parse(JSON.stringify(ctx)) as typeof ctx;
    crafted.cls.deleteRows[0].started = true;
    const spy = jest.spyOn(service as never, 'buildPreview' as never);
    (spy as unknown as jest.Mock)
      .mockResolvedValueOnce(ctx)
      .mockResolvedValueOnce(crafted);
    await expect(service.execute(DTO)).rejects.toBeInstanceOf(ConflictException);
    expect(tx.rollback).toHaveBeenCalled();
    expect(repo.deletePlanRows).not.toHaveBeenCalled();
  });

  it('DELETE 영향 행수가 기대와 다르면 롤백(커밋 금지)', async () => {
    const { service, repo, tx } = makeService(GATE_ON);
    repo.deletePlanRows.mockResolvedValue(1); // 기대 2
    await expect(service.execute(DTO)).rejects.toThrow();
    expect(tx.rollback).toHaveBeenCalled();
    expect(tx.commit).not.toHaveBeenCalled();
  });

  it('사후 검증(keep 불변·행수 정합) 실패 시 롤백', async () => {
    const { service, repo, tx } = makeService(GATE_ON);
    repo.loadPlanKeyRows.mockResolvedValue([
      // keep(serl1)의 날짜가 변해버린 상태 → 실패해야 함
      { PoPProcSerl: 1, TemplateSeq: 40, SrtDate: '20269999', EndDate: '20260706' },
      { PoPProcSerl: 4, TemplateSeq: 50, SrtDate: '20260707', EndDate: '20260707' },
      { PoPProcSerl: 5, TemplateSeq: 50, SrtDate: '20260709', EndDate: '20260709' },
    ]);
    await expect(service.execute(DTO)).rejects.toThrow();
    expect(tx.rollback).toHaveBeenCalled();
    expect(tx.commit).not.toHaveBeenCalled();
  });
});

describe('ApplyService.execute — 정상 경로', () => {
  it('DELETE(4열 PK) → INSERT(MAX+n) → Change 이력 → insertApply(tx) → 사후검증 → 커밋', async () => {
    const { service, repo, verRepo, tx } = makeService(GATE_ON);
    const r = await service.execute(DTO);

    expect(tx.begin).toHaveBeenCalled();
    expect(repo.deletePlanRows).toHaveBeenCalledWith(tx, 10, 100, [2, 3]);

    const insertedRows = repo.insertPlanRows.mock.calls[0][2] as {
      poPProcSerl: number; templateSeq: number; srtDate: string; endDate: string;
      itemClassSeq: number | null; serialNo: string | null;
    }[];
    expect(insertedRows.map((x) => x.poPProcSerl)).toEqual([4, 5]); // MAX(3)+n
    expect(insertedRows.every((x) => x.templateSeq === 50)).toBe(true);
    expect(insertedRows[0].srtDate).toBe('20260707');
    expect(insertedRows[1].srtDate).toBe('20260709');
    expect(insertedRows[0].itemClassSeq).toBe(1); // 계획 상수 승계
    expect(insertedRows[0].serialNo).toBe('SN-1');

    // Change 이력: 전역 MAX+1 채번 + 삭제행(replace+drop)당 1행, Prev_*에 이전값
    expect(repo.nextChangeSeq).toHaveBeenCalledWith(tx);
    const changeRows = repo.insertChangeRows.mock.calls[0][2] as {
      poPProcSerl: number; prevSrtDate: string; srtDate: string;
    }[];
    expect(repo.insertChangeRows.mock.calls[0][1]).toBe(1686);
    expect(changeRows.map((x) => x.poPProcSerl).sort()).toEqual([2, 3]);
    const rep = changeRows.find((x) => x.poPProcSerl === 2);
    expect(rep?.prevSrtDate).toBe('20260707');
    expect(rep?.srtDate).toBe('20260707');

    expect(verRepo.insertApply).toHaveBeenCalledWith(
      expect.objectContaining({
        prodPlanSeq: 100, popProcSeq: 10, fromTemplateSeq: 40, toTemplateSeq: 50,
        kept: 1, replaced: 1, added: 1,
      }),
      tx,
    );
    expect(tx.commit).toHaveBeenCalled();
    expect(tx.rollback).not.toHaveBeenCalled();
    expect(r.applySeq).toBe(77);
    expect(r.kept).toBe(1);
    expect(r.added).toBe(1);
  });

  it('preview와 execute는 동일 분류 함수(buildPreview)를 공유한다', async () => {
    const { service } = makeService(GATE_ON);
    const spy = jest.spyOn(service as never, 'buildPreview' as never);
    await service.preview(DTO);
    expect(spy).toHaveBeenCalledTimes(1);
    await service.execute(DTO);
    expect(spy).toHaveBeenCalledTimes(3); // 사전 1회 + tx 내부 재분류 1회
  });
});

describe('ApplyService.targets', () => {
  it('Ver 테이블 부재 시 400(DDL 백필 필요)', async () => {
    const { service, verRepo } = makeService();
    verRepo.tableExists.mockResolvedValue(false);
    await expect(service.targets()).rejects.toBeInstanceOf(BadRequestException);
  });
});
