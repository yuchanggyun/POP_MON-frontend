import { SvcProcessQueryRepository } from './process.query.repository';

/**
 * 수정 로드용 조회 유닛 — SP 실명/봉투/@ServiceSeq 계약(2026-08-25 .206 실측)과
 * 마스터 포트-SELECT의 무쓰기(원 SP isprog UPDATE 부작용 미이식) 회귀 가드.
 */
function mkRepo() {
  const calls: { kind: 'execute' | 'query'; target: string; inputs: Record<string, unknown> }[] =
    [];
  const request = () => {
    const inputs: Record<string, unknown> = {};
    const chain = {
      input: (name: string, _type: unknown, value: unknown) => {
        inputs[name] = value;
        return chain;
      },
      execute: (sp: string) => {
        calls.push({ kind: 'execute', target: sp, inputs });
        return Promise.resolve({ recordset: [] });
      },
      query: (sqlText: string) => {
        calls.push({ kind: 'query', target: sqlText, inputs });
        return Promise.resolve({ recordset: [] });
      },
    };
    return chain;
  };
  const repo = new SvcProcessQueryRepository({ request } as any);
  return { repo, calls };
}

describe('SvcProcessQueryRepository', () => {
  it('마스터: 포트-SELECT(파라미터화 query) — 원 SP의 isprog UPDATE 부작용을 이식하지 않는다', async () => {
    const { repo, calls } = mkRepo();
    await repo.queryMaster(38051);

    expect(calls).toHaveLength(1);
    expect(calls[0].kind).toBe('query'); // EXEC 금지 대상(evdm_SSIASCustProcQuery2) — 직접 SELECT
    expect(calls[0].inputs).toMatchObject({ companySeq: 1, procSeq: 38051 });
    const sqlText = calls[0].target;
    // 회귀 가드: 조회 경로에 쓰기 문장이 섞이면 안 된다(원 SP의 UPDATE ... isprog 함정)
    expect(sqlText).not.toMatch(/\b(UPDATE|INSERT|DELETE|MERGE)\b/i);
    // 저장 계약 원값 + 패스스루 3종(ProcPhoto/FileSeq) + 이름 복원 필드
    for (const col of ['A.ProcTitme', 'E.ProcPhoto', 'E.FileSeq', 'A.Remark', 'CustName', 'CfmCode']) {
      expect(sqlText).toContain(col);
    }
  });

  it('투입자재 Q1/부대비매출 Q2: 같은 SP, WorkingTag·@ServiceSeq(2000175/2000210)만 상이', async () => {
    const { repo, calls } = mkRepo();
    await repo.queryItems(38051, 'Q1');
    await repo.queryItems(38051, 'Q2');

    expect(calls.map((c) => c.target)).toEqual([
      'EVDM_SSIASCustProcItemQuery',
      'EVDM_SSIASCustProcItemQuery',
    ]);
    expect(calls[0].inputs).toMatchObject({ WorkingTag: 'Q1', ServiceSeq: 2000175 });
    expect(calls[1].inputs).toMatchObject({ WorkingTag: 'Q2', ServiceSeq: 2000210 });
    expect(calls[0].inputs.xmlDocument).toBe(
      '<ROOT><DataBlock1><ProcSeq>38051</ProcSeq></DataBlock1></ROOT>',
    );
  });

  it('작업시간/부대비매입: DataBlock1 봉투 + @2000176/@2000357', async () => {
    const { repo, calls } = mkRepo();
    await repo.queryWorks(7);
    await repo.queryBuys(7);

    expect(calls[0].target).toBe('EVDM_SSIASCustProcWorkQuery');
    expect(calls[0].inputs).toMatchObject({ ServiceSeq: 2000176 });
    expect(calls[1].target).toBe('EVDM_SSIASCustProcItemBuyQuery');
    expect(calls[1].inputs).toMatchObject({ ServiceSeq: 2000357 });
    expect(calls[1].inputs.xmlDocument).toBe(
      '<ROOT><DataBlock1><ProcSeq>7</ProcSeq></DataBlock1></ROOT>',
    );
  });

  it('품질관리: ★DataBlock9 봉투(저장과 동일) + @2000410', async () => {
    const { repo, calls } = mkRepo();
    await repo.queryQcs(7);

    expect(calls[0].target).toBe('evdm_SSIASCustProcQcQuery');
    expect(calls[0].inputs).toMatchObject({ ServiceSeq: 2000410 });
    expect(calls[0].inputs.xmlDocument).toBe(
      '<ROOT><DataBlock9><ProcSeq>7</ProcSeq></DataBlock9></ROOT>',
    );
  });
});
