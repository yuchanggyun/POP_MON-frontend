/**
 * 기종 드롭다운 원천 회귀 장치 (B-7).
 *
 * 배경: 가상지시는 **계획이 없는 것을 위한 체계**인데, 발행 화면의 기종 목록이
 *   「POP 계획에 실사용된 기종」에서만 나왔다. 그 결과 CP 붐제관 기종 22개는
 *   마스터에 있어도 계획 사용이 0건이라 드롭다운에 뜨지 않았고 **발행 자체가 불가능**했다.
 *
 * 고정하는 계약:
 *   ① 검색어가 없으면 마스터 절이 **꺼진다**(HasKeyword=0) — 기존 목록과 동일해야 하므로
 *   ② 검색어가 있으면 마스터 절이 켜진다(HasKeyword=1)
 *   ③ 마스터 조회는 MajorSeq=2001 로 좁히고 상한이 걸려 있다
 *
 * 실DB 무회귀 실증은 커밋 메시지와 repository 주석에 있다
 * (검색어 없음: 기존 150 = 신규 150, 집합·정렬 동일 / '붐제관': 0 → 22).
 */
import { PopVirtWorkEntryProcRepository } from './pop-virt-work-entry.proc.repository';

type Captured = { sql: string; inputs: Record<string, unknown> };

function newRepo(): { repo: PopVirtWorkEntryProcRepository; captured: Captured[] } {
  const captured: Captured[] = [];
  const mssql = {
    request: () => {
      const inputs: Record<string, unknown> = {};
      const req = {
        input: (name: string, _type: unknown, value: unknown) => {
          inputs[name] = value;
          return req;
        },
        query: async (sql: string) => {
          captured.push({ sql, inputs: { ...inputs } });
          return { recordset: [] as unknown[] };
        },
      };
      return req;
    },
    getPool: () => ({}),
  };
  const logger = {
    setContext: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  };
  return {
    repo: new PopVirtWorkEntryProcRepository(mssql as never, logger as never),
    captured,
  };
}

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();

describe('fetchModels — 기종 원천 (B-7)', () => {
  it('검색어가 없으면 마스터 절이 꺼진다 — 기존 목록과 동일해야 한다', async () => {
    const { repo, captured } = newRepo();
    await repo.fetchModels({});
    expect(captured).toHaveLength(1);
    expect(captured[0].inputs.HasKeyword).toBe(0);
    expect(captured[0].inputs.Keyword).toBe('%%');
  });

  it('빈 문자열 검색어도 꺼진 것으로 본다 — 화면이 최초에 보내는 값이다', async () => {
    const { repo, captured } = newRepo();
    await repo.fetchModels({ keyword: '' });
    expect(captured[0].inputs.HasKeyword).toBe(0);
  });

  it('검색어가 있으면 마스터 절이 켜진다', async () => {
    const { repo, captured } = newRepo();
    await repo.fetchModels({ keyword: '붐제관' });
    expect(captured[0].inputs.HasKeyword).toBe(1);
    expect(captured[0].inputs.Keyword).toBe('%붐제관%');
  });

  it('마스터 조회는 MajorSeq=2001 로 좁히고 상한이 걸린다', async () => {
    const { repo, captured } = newRepo();
    await repo.fetchModels({ keyword: 'CP' });
    const sql = norm(captured[0].sql);
    expect(sql).toContain('UNION');
    expect(sql).toContain('M.MajorSeq = 2001');
    expect(sql).toContain('@HasKeyword = 1');
    expect(sql).toMatch(/SELECT TOP 200/);
    // 마스터 절도 같은 검색어로 좁혀야 한다 — 안 그러면 4,879건이 상한까지 쏟아진다
    expect(sql).toContain('M.MinorName LIKE @Keyword');
  });

  it('계획 원천 절은 그대로 남아 있다 — 기존 결과를 잃지 않는다', async () => {
    const { repo, captured } = newRepo();
    await repo.fetchModels({});
    const sql = norm(captured[0].sql);
    expect(sql).toContain('FROM EVDM_TPDPOPDailyProdPlan P');
    expect(sql).toContain('P.ModelSeq IS NOT NULL');
  });
});
