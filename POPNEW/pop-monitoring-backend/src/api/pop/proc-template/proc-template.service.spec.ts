import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DB_TOUCH_SENTINEL,
  makeMetaCrudExecutorProbe,
} from '@test-utils/meta-crud-executor-probe';
import { MetaCrudExecutor } from '../meta-crud/meta-crud.executor';
import { ProcTemplateRepository } from './proc-template.repository';
import { ProcTemplateService } from './proc-template.service';

type Row = Record<string, unknown>;

/** execWriteChain 호출 기록 스텁. 반환행은 입력행 그대로(A행 TemplateSeq echo 시나리오는 개별 지정). */
function makeExecutor(overrides?: {
  writeRows?: (chainKey: string, rows: readonly Row[]) => Row[];
  writeOk?: (chainKey: string) => boolean;
}) {
  const calls: { key: string; rows: Row[] }[] = [];
  const executor = {
    execQuery: jest.fn(async () => [] as Row[]),
    execWriteChain: jest.fn(async (_reg, key: string, rows: readonly Row[]) => {
      calls.push({ key, rows: rows as Row[] });
      return {
        ok: overrides?.writeOk ? overrides.writeOk(key) : true,
        rows: overrides?.writeRows ? overrides.writeRows(key, rows) : (rows as Row[]),
      };
    }),
  } as unknown as MetaCrudExecutor;
  return { executor, calls };
}

const repo = {} as ProcTemplateRepository;
const config = (gate: string | undefined) =>
  ({ get: (k: string) => (k === 'POP_META_PROCTEMPLATE_WRITE_ENABLED' ? gate : '603') }) as unknown as ConfigService;

const MASTER_A = { WorkingTag: 'A', TemplateSeq: 0, ClassSeq: 11, ClassName: 'C', TemplateName: 'NZ', Remark: '' };
const DETAIL_A = { WorkingTag: 'A', Serl: 0, ProcTypeSeq: 55, ProcTypeName: 'P', ProcNo: 10, IsLastProc: '1', ToProcNo: 0 };

describe('ProcTemplateService.save — 게이트', () => {
  it('게이트 미개방이면 403 (실행기 호출 0)', async () => {
    const { executor, calls } = makeExecutor();
    const svc = new ProcTemplateService(executor, repo, config(undefined));
    await expect(svc.save({ master: [MASTER_A], detail: [] })).rejects.toBeInstanceOf(ForbiddenException);
    expect(calls).toHaveLength(0);
  });
});

describe('ProcTemplateService.save — 모호부모 가드', () => {
  it('기존 부모 선택 + 신규(A) 동시 → 400', async () => {
    const { executor } = makeExecutor();
    const svc = new ProcTemplateService(executor, repo, config('true'));
    await expect(
      svc.save({ master: [MASTER_A], detail: [DETAIL_A], selectedTemplateSeq: 9 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('마스터 D + 디테일 동시 → 400 (계단삭제가 Item을 지움)', async () => {
    const { executor } = makeExecutor();
    const svc = new ProcTemplateService(executor, repo, config('true'));
    await expect(
      svc.save({
        master: [{ WorkingTag: 'D', TemplateSeq: 9 }],
        detail: [{ ...DETAIL_A, WorkingTag: 'U', Serl: 1 }],
        selectedTemplateSeq: 9,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('ProcTemplateService.save — 체인 오케스트레이션', () => {
  it('마스터 D 단독: saveMaster만 실행(Item 계단삭제는 Save SP 위임, Sub reconcile 없음)', async () => {
    const { executor, calls } = makeExecutor();
    const svc = new ProcTemplateService(executor, repo, config('true'));
    const res = await svc.save({ master: [{ WorkingTag: 'D', TemplateSeq: 9 }], detail: [] });
    expect(res.ok).toBe(true);
    expect(calls.map((c) => c.key)).toEqual(['saveMaster']);
  });

  it('A 흐름: saveMaster → saveItem 순서 + 채번 TemplateSeq를 Item에 int 주입', async () => {
    const { executor, calls } = makeExecutor({
      writeRows: (key, rows) =>
        key === 'saveMaster'
          ? [{ ...(rows[0] as Row), TemplateSeq: 4242 }] // Check SP 채번 echo
          : (rows as Row[]),
    });
    const svc = new ProcTemplateService(executor, repo, config('true'));
    const res = await svc.save({ master: [MASTER_A], detail: [DETAIL_A], selectedTemplateSeq: 0 });
    expect(res.ok).toBe(true);
    expect(calls.map((c) => c.key)).toEqual(['saveMaster', 'saveItem']);
    expect(calls[1].rows[0].TemplateSeq).toBe(4242);
  });

  it('U 흐름: selectedTemplateSeq를 부모키로 시드해 Item에 주입(마스터 미변경)', async () => {
    const { executor, calls } = makeExecutor();
    const svc = new ProcTemplateService(executor, repo, config('true'));
    await svc.save({
      master: [],
      detail: [{ ...DETAIL_A, WorkingTag: 'U', Serl: 2 }],
      selectedTemplateSeq: 88,
    });
    expect(calls.map((c) => c.key)).toEqual(['saveItem']);
    expect(calls[0].rows[0].TemplateSeq).toBe(88);
  });

  it('부모 미확정(선택 0 + 마스터 A 없음) + 디테일 존재 → 거부 메시지', async () => {
    const { executor } = makeExecutor();
    const svc = new ProcTemplateService(executor, repo, config('true'));
    const res = await svc.save({ master: [], detail: [DETAIL_A], selectedTemplateSeq: 0 });
    expect(res.ok).toBe(false);
    expect(String(res.results.saveItem?.rows[0].Result)).toContain('TemplateSeq');
  });

  it('saveMaster 실패 시 saveItem 미실행', async () => {
    const { executor, calls } = makeExecutor({ writeOk: (key) => key !== 'saveMaster' });
    const svc = new ProcTemplateService(executor, repo, config('true'));
    const res = await svc.save({ master: [MASTER_A], detail: [DETAIL_A] });
    expect(res.ok).toBe(false);
    expect(calls.map((c) => c.key)).toEqual(['saveMaster']);
  });
});

// ── 혼합 저장 차단 실증 (ARCH-01 B안, PgmSeq 2003579) ────────────────────────
// 마스터 evdm_SPDPOPProcTemplateCheck = P1, Item ...ItemCheck = P2 → 둘 다 검증.
describe('ProcTemplateService.save — 혼합 저장 차단', () => {
  const M_A2 = { ...MASTER_A, TemplateName: 'NZ2' };
  const M_U = { WorkingTag: 'U', TemplateSeq: 47, ClassSeq: 11, ClassName: 'C', TemplateName: '이름변경', Remark: '' };
  const M_D = { WorkingTag: 'D', TemplateSeq: 46, ClassSeq: 0, ClassName: '', TemplateName: '', Remark: '' };
  const D_A2 = { ...DETAIL_A, ProcNo: 20 };
  const D_U = { ...DETAIL_A, WorkingTag: 'U', Serl: 3 };
  const D_D = { ...DETAIL_A, WorkingTag: 'D', Serl: 4 };

  function withRealEngine() {
    const probe = makeMetaCrudExecutorProbe();
    const env: Record<string, string> = {
      POP_META_PROCTEMPLATE_WRITE_ENABLED: 'true',
      POP_META_USER_SEQ: '603',
    };
    const svc = new ProcTemplateService(
      probe.executor,
      repo,
      { get: (k: string) => env[k] } as unknown as ConfigService,
    );
    return { probe, svc };
  }

  it.each([
    ['마스터 A+U', { master: [MASTER_A, M_U], detail: [], selectedTemplateSeq: 0 }],
    ['마스터 U+A', { master: [M_U, MASTER_A], detail: [], selectedTemplateSeq: 0 }],
    ['Item A+U', { master: [], detail: [DETAIL_A, D_U], selectedTemplateSeq: 47 }],
    ['Item U+A', { master: [], detail: [D_U, DETAIL_A], selectedTemplateSeq: 47 }],
  ])('%s → 400 + DB 무접촉', async (_label, body) => {
    const { probe, svc } = withRealEngine();
    await expect(svc.save(body)).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.save(body)).rejects.toThrow(/ARCH-01/);
    expect(probe.getPoolCalls()).toBe(0);
  });

  it('마스터 A+D는 D-분기(계단삭제)로 새지 않고 혼합으로 거부된다', async () => {
    // 서비스는 `master.some(D)` 만 보고 D-분기를 타므로, A가 섞여 있으면 A행이
    // 계단삭제 체인에 실려 들어간다 — 엔진 가드가 그 앞에서 막아야 한다.
    const { probe, svc } = withRealEngine();
    await expect(
      svc.save({ master: [MASTER_A, M_D], detail: [], selectedTemplateSeq: 0 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(probe.getPoolCalls()).toBe(0);
  });

  it('마스터 A(단일) + Item 혼합 → saveMaster도 실행되지 않는다(원자성)', async () => {
    const { probe, svc } = withRealEngine();
    await expect(
      svc.save({ master: [MASTER_A], detail: [D_U, DETAIL_A], selectedTemplateSeq: 0 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(probe.getPoolCalls()).toBe(0);
  });

  it.each([
    ['마스터 A만', { master: [MASTER_A, M_A2], detail: [], selectedTemplateSeq: 0 }],
    ['마스터 U만', { master: [M_U], detail: [], selectedTemplateSeq: 47 }],
    ['마스터 D만', { master: [M_D], detail: [], selectedTemplateSeq: 0 }],
    ['Item A만', { master: [], detail: [DETAIL_A, D_A2], selectedTemplateSeq: 47 }],
    ['Item U+D', { master: [], detail: [D_U, D_D], selectedTemplateSeq: 47 }],
    ['마스터 U + Item A', { master: [M_U], detail: [DETAIL_A], selectedTemplateSeq: 47 }],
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
