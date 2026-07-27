import { WarrantyWriteRepository } from './warranty-period.write.repository';

describe('WarrantyWriteRepository.write', () => {
  it('update: Check→Save 순차 EXEC, rollbackOnly 전달', async () => {
    const seq: string[] = [];
    const fakeTx: any = {
      begin: async () => {},
      commit: async () => seq.push('commit'),
      rollback: async () => seq.push('rollback'),
      request: () => ({}),
    };
    const execSp = jest.fn().mockResolvedValue({ recordsets: [[{ Result: null }]] });
    const repo = new WarrantyWriteRepository({ getPool: () => ({}) } as any, {
      execSp,
      _mkTx: () => fakeTx,
    });
    await repo.write(
      {
        mode: 'update',
        assureSeq: 1,
        assureDateFr: '20260101',
        assureDateTo: '20261231',
        remark: 'x',
        buyerSellDate: '20260102',
        buyerCustSeq: '40131',
      } as any,
      { rollbackOnly: true },
    );
    expect(execSp).toHaveBeenCalledTimes(2);
    expect(execSp.mock.calls[0][1]).toBe('evdm_SSIASAssureCheck');
    expect(execSp.mock.calls[1][1]).toBe('evdm_SSIASAssureSave');
    expect(seq).toEqual(['rollback']);
  });

  it('update: 5필드 중 하나(buyerCustSeq)라도 undefined(누락)면 즉시 throw, execSp 미호출', async () => {
    const fakeTx: any = {
      begin: async () => {},
      commit: async () => {},
      rollback: async () => {},
      request: () => ({}),
    };
    const execSp = jest.fn().mockResolvedValue({ recordsets: [[{ Result: null }]] });
    const repo = new WarrantyWriteRepository({ getPool: () => ({}) } as any, {
      execSp,
      _mkTx: () => fakeTx,
    });

    await expect(
      repo.write(
        {
          mode: 'update',
          assureSeq: 1,
          assureDateFr: '20260101',
          assureDateTo: '20261231',
          remark: 'x',
          buyerSellDate: '20260102',
          // buyerCustSeq 누락(undefined)
        } as any,
        { rollbackOnly: true },
      ),
    ).rejects.toThrow(/전체 필드 필수/);
    expect(execSp).not.toHaveBeenCalled();
  });

  it('update: remark가 빈 문자열("")이면 허용(누락 아님) — execSp 정상 호출', async () => {
    const fakeTx: any = {
      begin: async () => {},
      commit: async () => {},
      rollback: async () => {},
      request: () => ({}),
    };
    const execSp = jest.fn().mockResolvedValue({ recordsets: [[{ Result: null }]] });
    const repo = new WarrantyWriteRepository({ getPool: () => ({}) } as any, {
      execSp,
      _mkTx: () => fakeTx,
    });

    await repo.write(
      {
        mode: 'update',
        assureSeq: 1,
        assureDateFr: '20260101',
        assureDateTo: '20261231',
        remark: '',
        buyerSellDate: '',
        buyerCustSeq: '0',
      } as any,
      { rollbackOnly: true },
    );
    expect(execSp).toHaveBeenCalledTimes(2);
  });

  it('delete: 2단 EXEC', async () => {
    const fakeTx: any = {
      begin: async () => {},
      commit: async () => {},
      rollback: async () => {},
      request: () => ({}),
    };
    const execSp = jest.fn().mockResolvedValue({ recordsets: [[{ Result: null }]] });
    const repo = new WarrantyWriteRepository({ getPool: () => ({}) } as any, {
      execSp,
      _mkTx: () => fakeTx,
    });
    await repo.write({ mode: 'delete', assureSeq: 5 } as any, { rollbackOnly: true });
    expect(execSp).toHaveBeenCalledTimes(2);
  });

  // E2 개방 전 수정 FIX1(대칭+정확성) — db206 실측(evdm_SSIASAssureCheck 소스): Result는
  // SELECT * 최종 출력에 실려 나오고, reception/repair-result와 동일하게 비어있지 않으면
  // 차단해야 한다(기존엔 무시하고 곧바로 Save 호출 — 리뷰 지적).
  it('update: Check 출력 Result가 비어있지 않으면 Save 호출 없이 throw', async () => {
    const fakeTx: any = {
      begin: async () => {},
      commit: async () => {},
      rollback: async () => {},
      request: () => ({}),
    };
    const execSp = jest.fn().mockResolvedValueOnce({
      recordsets: [[{ Result: '보증시작일이 보증종료일보다 늦습니다', AssureDateFr: '20261231', AssureDateTo: '20260101' }]],
    });
    const repo = new WarrantyWriteRepository({ getPool: () => ({}) } as any, {
      execSp,
      _mkTx: () => fakeTx,
    });

    await expect(
      repo.write(
        {
          mode: 'update',
          assureSeq: 1,
          assureDateFr: '20261231',
          assureDateTo: '20260101',
          remark: 'x',
          buyerSellDate: '',
          buyerCustSeq: '0',
        } as any,
        { rollbackOnly: true },
      ),
    ).rejects.toThrow(/검증 실패/);
    expect(execSp).toHaveBeenCalledTimes(1);
    expect(execSp.mock.calls[0][1]).toBe('evdm_SSIASAssureCheck');
  });

  // db206 실측(SP 소스 44행 UPDATE): BuyerSellDate 입력 시 Check가 AssureDateFr을
  // BuyerSellDate로 강제 재기록해 출력에 싣는다 — Save는 이 값을 반영해야 ERP와 일치한다.
  it('update: Check 출력의 AssureDateFr/AssureDateTo(변환값)를 Save XML에 반영', async () => {
    const fakeTx: any = {
      begin: async () => {},
      commit: async () => {},
      rollback: async () => {},
      request: () => ({}),
    };
    const execSp = jest
      .fn()
      .mockResolvedValueOnce({
        recordsets: [[{ Result: null, AssureDateFr: '20260102', AssureDateTo: '20261231' }]],
      })
      .mockResolvedValueOnce({ recordsets: [[]] });
    const repo = new WarrantyWriteRepository({ getPool: () => ({}) } as any, {
      execSp,
      _mkTx: () => fakeTx,
    });

    await repo.write(
      {
        mode: 'update',
        assureSeq: 1,
        // 프론트가 명시 전송한 값(BuyerSellDate 미적용 상태) — Check가 BuyerSellDate로 덮어씀
        assureDateFr: '20260101',
        assureDateTo: '20261231',
        remark: 'x',
        buyerSellDate: '20260102',
        buyerCustSeq: '40131',
      } as any,
      { rollbackOnly: true },
    );

    const saveXml = execSp.mock.calls[1][2].find((i: any) => i.name === 'xmlDocument').value;
    expect(saveXml).toContain('<AssureDateFr>20260102</AssureDateFr>');
    expect(saveXml).toContain('<AssureDateTo>20261231</AssureDateTo>');
  });

  // E2 개방 전 수정 FIX2(감사 귀속) — 세션 userSeq를 stdIn UserSeq에 반영.
  it('userSeq 지정 시 stdIn의 UserSeq에 반영, 미지정 시 0(기존 동작)', async () => {
    const fakeTx: any = {
      begin: async () => {},
      commit: async () => {},
      rollback: async () => {},
      request: () => ({}),
    };
    const execSp = jest.fn().mockResolvedValue({ recordsets: [[{ Result: null }]] });
    const repo = new WarrantyWriteRepository({ getPool: () => ({}) } as any, {
      execSp,
      _mkTx: () => fakeTx,
    });

    await repo.write({ mode: 'delete', assureSeq: 5, userSeq: 4321 } as any, { rollbackOnly: true });
    const userSeqCheck = execSp.mock.calls[0][2].find((i: any) => i.name === 'UserSeq').value;
    expect(userSeqCheck).toBe(4321);

    execSp.mockClear();
    await repo.write({ mode: 'delete', assureSeq: 5 } as any, { rollbackOnly: true });
    const userSeqDefault = execSp.mock.calls[0][2].find((i: any) => i.name === 'UserSeq').value;
    expect(userSeqDefault).toBe(0);
  });
});
