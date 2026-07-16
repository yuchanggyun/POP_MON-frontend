import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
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
