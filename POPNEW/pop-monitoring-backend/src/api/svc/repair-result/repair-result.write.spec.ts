import { RepairResultWriteRepository } from './repair-result.write.repository';

/**
 * 브리프 STEP1 골격은 EXEC 호출 횟수를 "실행 스텝 수(STEP0 확정값)"로 정확히 단언하도록
 * 지시했다. STEP0 실측(db206, `_TCAServiceMethodKWF`+`_TCAPgmMethodItem` 실측, 클래스 상단
 * 주석 §① 참조) 결과 실제 체인은 브리프/discovery 0727 추정과 달리 **헤더(Check→Save) 먼저,
 * 품목(ItemCheck→ItemSave) 나중**인 4단(품목 0건이면 2단으로 단축 — 실제 K-Studio 클라이언트
 * Lua `GoTo('END')`와 동일 동작)으로 확정됐다. 아래 테스트는 이 실측 순서/개수를 정확히
 * 단언한다(브리프 골격의 flat `{recvSeq:1}` 입력 예시는 header/items 중첩 구조로 조정 — 실제
 * DataBlock1(헤더)/DataBlock3(품목) 2계층 스키마를 반영).
 */
function makeHeader(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    workingTag: 'A' as const,
    recvSeq: 71057,
    workOrderDate: '20260728',
    empSeq: 0,
    itemSeq: 213375,
    laborCost: 0,
    isFinish: '0',
    finishDate: '        ',
    chargeType: 1061002,
    custSeq: 0,
    ...overrides,
  };
}

function makeItem(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    workingTag: 'A' as const,
    itemSeq: 542482,
    qty: 2,
    price: 0,
    curAmt: 0,
    curVat: 0,
    totalAmt: 0,
    umOutType: 8025025,
    ...overrides,
  };
}

function mkFakeTx(seq: string[]) {
  return {
    begin: async () => {},
    commit: async () => seq.push('commit'),
    rollback: async () => seq.push('rollback'),
    request: () => ({}),
  } as any;
}

describe('RepairResultWriteRepository.write', () => {
  it('앱락 획득 후 헤더+품목 4단(HeaderCheck→HeaderSave→ItemCheck→ItemSave) 순차 EXEC, rollbackOnly', async () => {
    const seq: string[] = [];
    const fakeTx = mkFakeTx(seq);
    const execSp = jest
      .fn()
      .mockResolvedValueOnce({ recordsets: [[{ WorkProgressSeq: 15, Result: null }]] }) // HeaderCheck
      .mockResolvedValueOnce({ recordsets: [[]] }) // HeaderSave
      .mockResolvedValueOnce({ recordsets: [[{ WorkProgressSerl: 1, Result: null }]] }) // ItemCheck
      .mockResolvedValueOnce({ recordsets: [[]] }); // ItemSave
    const getApplock = jest.fn().mockResolvedValue(undefined);
    const repo = new RepairResultWriteRepository({ getPool: () => ({}) } as any, {
      execSp,
      getApplock,
      _mkTx: () => fakeTx,
    });

    const out = await repo.write(
      { header: makeHeader(), items: [makeItem()] },
      { rollbackOnly: true },
    );

    expect(getApplock).toHaveBeenCalledTimes(1);
    expect(execSp.mock.calls.map((c) => c[1])).toEqual([
      'evdm_SSIASCustWorkOrderResultCheck',
      'evdm_SSIASCustWorkOrderResultSave',
      'evdm_SSIASCustWorkOrderResultItemCheck',
      'evdm_SSIASCustWorkOrderResultItemSave',
    ]);
    expect(out).toEqual({ workProgressSeq: 15, items: [{ workProgressSerl: 1 }] });
    expect(seq).toEqual(['rollback']);
  });

  it('품목 0건이면 헤더 2단(HeaderCheck→HeaderSave)만 EXEC — 품목 체인 스킵(GoTo END와 동일)', async () => {
    const seq: string[] = [];
    const fakeTx = mkFakeTx(seq);
    const execSp = jest
      .fn()
      .mockResolvedValueOnce({ recordsets: [[{ WorkProgressSeq: 16, Result: null }]] })
      .mockResolvedValueOnce({ recordsets: [[]] });
    const getApplock = jest.fn().mockResolvedValue(undefined);
    const repo = new RepairResultWriteRepository({ getPool: () => ({}) } as any, {
      execSp,
      getApplock,
      _mkTx: () => fakeTx,
    });

    const out = await repo.write({ header: makeHeader() }, { rollbackOnly: true });

    expect(execSp.mock.calls.map((c) => c[1])).toEqual([
      'evdm_SSIASCustWorkOrderResultCheck',
      'evdm_SSIASCustWorkOrderResultSave',
    ]);
    expect(out).toEqual({ workProgressSeq: 16, items: [] });
  });

  it('헤더 Check 차단(Result 비어있지 않음)이면 Save/품목 호출 없이 중단', async () => {
    const fakeTx = mkFakeTx([]);
    const execSp = jest
      .fn()
      .mockResolvedValueOnce({ recordsets: [[{ WorkProgressSeq: null, Result: '오류' }]] });
    const getApplock = jest.fn().mockResolvedValue(undefined);
    const repo = new RepairResultWriteRepository({ getPool: () => ({}) } as any, {
      execSp,
      getApplock,
      _mkTx: () => fakeTx,
    });

    await expect(repo.write({ header: makeHeader(), items: [makeItem()] }, {})).rejects.toThrow();
    expect(execSp).toHaveBeenCalledTimes(1);
  });

  it('품목 Check 차단이면 ItemSave 호출 없이 중단(헤더는 이미 저장된 상태로 전파)', async () => {
    const fakeTx = mkFakeTx([]);
    const execSp = jest
      .fn()
      .mockResolvedValueOnce({ recordsets: [[{ WorkProgressSeq: 15, Result: null }]] })
      .mockResolvedValueOnce({ recordsets: [[]] })
      .mockResolvedValueOnce({ recordsets: [[{ WorkProgressSerl: null, Result: '재고부족' }]] });
    const getApplock = jest.fn().mockResolvedValue(undefined);
    const repo = new RepairResultWriteRepository({ getPool: () => ({}) } as any, {
      execSp,
      getApplock,
      _mkTx: () => fakeTx,
    });

    await expect(
      repo.write({ header: makeHeader(), items: [makeItem()] }, {}),
    ).rejects.toThrow();
    expect(execSp).toHaveBeenCalledTimes(3);
  });

  // E2 개방 전 수정 FIX2(감사 귀속) — 세션 userSeq를 stdIn UserSeq에 반영.
  it('userSeq 지정 시 stdIn의 UserSeq에 반영, 미지정 시 0(기존 동작)', async () => {
    const fakeTx = mkFakeTx([]);
    const execSp = jest
      .fn()
      .mockResolvedValue({ recordsets: [[{ WorkProgressSeq: 16, Result: null }]] });
    const getApplock = jest.fn().mockResolvedValue(undefined);
    const repo = new RepairResultWriteRepository({ getPool: () => ({}) } as any, {
      execSp,
      getApplock,
      _mkTx: () => fakeTx,
    });

    await repo.write({ header: makeHeader(), userSeq: 4321 }, { rollbackOnly: true });
    const userSeqCheck = execSp.mock.calls[0][2].find((i: any) => i.name === 'UserSeq').value;
    expect(userSeqCheck).toBe(4321);

    execSp.mockClear();
    await repo.write({ header: makeHeader() }, { rollbackOnly: true });
    const userSeqDefault = execSp.mock.calls[0][2].find((i: any) => i.name === 'UserSeq').value;
    expect(userSeqDefault).toBe(0);
  });

  it('헤더 필수 필드 누락 시 트랜잭션 진입 전 즉시 throw, execSp/getApplock 미호출', async () => {
    const execSp = jest.fn();
    const getApplock = jest.fn();
    const repo = new RepairResultWriteRepository({ getPool: () => ({}) } as any, {
      execSp,
      getApplock,
    });

    await expect(
      repo.write({ header: { workingTag: 'A' } as any }, {}),
    ).rejects.toThrow(/필수 필드 누락/);
    expect(execSp).not.toHaveBeenCalled();
    expect(getApplock).not.toHaveBeenCalled();
  });

  it("workingTag='U'인데 workProgressSeq 누락 시 즉시 throw", async () => {
    const execSp = jest.fn();
    const repo = new RepairResultWriteRepository({ getPool: () => ({}) } as any, { execSp });

    await expect(
      repo.write({ header: makeHeader({ workingTag: 'U' }) as any }, {}),
    ).rejects.toThrow(/workProgressSeq/);
    expect(execSp).not.toHaveBeenCalled();
  });
});
