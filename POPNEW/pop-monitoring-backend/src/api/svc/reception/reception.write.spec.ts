import { ReceptionWriteRepository, ReceptionWriteInput } from './reception.write.repository';

/**
 * ⚠ 브리프(svcw-task-C1-brief.md) STEP1 골격은 Check→Save→ItemSave 3단 EXEC를 가정했으나,
 * STEP0 실측(db206)으로 확정 반박됨: `_TCAServiceMethodKWF`(ServiceSeq=2000059,MethodSeq=2)의
 * ItemSave 단계(OrderSeq=3)는 `NotUse=1`이고, 런타임 캐시 생성 SP
 * `_SCAServiceMethodKWFMakeCache`가 `WHERE ... AND NotUse <> 1`로 이 단계를 캐시에서
 * 제외한다 — 즉 실제 화면 저장 버튼은 Check→Save 2단만 실행한다(ItemSave는 절대 호출 안 됨,
 * PgmMethodItem 직결 바인딩도 없음). 이 테스트는 실측된 실제 동작(2단)을 검증한다.
 * 상세 근거는 reception.write.repository.ts 클래스 상단 주석 + report §STEP0 참조.
 */
const baseInput: ReceptionWriteInput = {
  custSeq: 127933,
  ashClass: 0,
  asmClass: 0,
  aslClass: 0,
  recvDate: '20260728',
  recvTime: '0900',
  recvDeptSeq: 885,
  recvEmpSeq: 140,
  reqDate: '20260728',
  reqTime: '0900',
  reqName: '홍길동',
  reqCall: '010-0000-0000',
  deptSeq: 885,
  empSeq: 140,
  chargeType: 0,
  itemSeq: 1032226,
  serialNo: '0017',
  asState: '테스트 접수',
  bizUnit: 1,
  // evdm_Tr_TSIASCustRecv 트리거가 evdm_TSIASAssure(LotNo NOT NULL)에 그대로 복사하므로 필수
  // (STEP3 db206 실검증 중 발견, 클래스 상단 주석 참조).
  lotNo: 'LP15000HPN',
};

describe('ReceptionWriteRepository.write', () => {
  it('Check→Save 순차, Check 채번(RecvSeq/RecvNo)을 Save에 반영, rollbackOnly', async () => {
    const seq: string[] = [];
    const fakeTx: any = {
      begin: async () => {},
      commit: async () => seq.push('commit'),
      rollback: async () => seq.push('rollback'),
      request: () => ({}),
    };
    const execSp = jest
      .fn()
      .mockResolvedValueOnce({ recordsets: [[{ RecvSeq: 999, RecvNo: 'SI-999', Result: null }]] })
      .mockResolvedValueOnce({ recordsets: [[]] });
    const repo = new ReceptionWriteRepository({ getPool: () => ({}) } as any, {
      execSp,
      _mkTx: () => fakeTx,
    });

    const r = await repo.write(baseInput, { rollbackOnly: true });

    expect(execSp.mock.calls.map((c: any) => c[1])).toEqual([
      'evdm_SSIASCustRecvCheck',
      'evdm_SSIASCustRecvSave',
    ]);
    // Save EXEC에 실린 xmlDocument에 Check가 채번한 RecvSeq/RecvNo가 반영됐는지 확인
    const saveXml = execSp.mock.calls[1][2].find((i: any) => i.name === 'xmlDocument').value;
    expect(saveXml).toContain('<RecvSeq>999</RecvSeq>');
    expect(saveXml).toContain('<RecvNo>SI-999</RecvNo>');
    // ★계약 전환: 미지정 낙관필드도 원화면과 동일하게 0/'' 항상 직렬화(운영 NULL율 실측)
    expect(saveXml).toContain('<SuffName></SuffName>');
    expect(saveXml).toContain('<WorkOilCapa1>0</WorkOilCapa1>');
    expect(saveXml).toContain('<FailDate></FailDate>');
    // 예외 2종은 원화면도 NULL — 미지정 시 미전송 유지
    expect(saveXml).not.toContain('<ZipCD>');
    expect(saveXml).not.toContain('<BuyerSellDate>');
    expect(r).toEqual({ recvSeq: 999, recvNo: 'SI-999' });
    expect(seq).toEqual(['rollback']);
  });

  // R3 — 호기/사양(추가정보)은 별도 ItemSave 가 아니라 DataBlock1 로 실려 Save SP 가
  // EVDM_TSIASCustRecv 에 저장한다(운영 실측). Save/Check XML 에 필드가 실리는지 + 여전히 2단인지 검증.
  it('호기/사양 필드가 DataBlock1(Check·Save XML)에 실리고, EXEC 는 여전히 Check→Save 2단', async () => {
    const fakeTx: any = {
      begin: async () => {},
      commit: async () => {},
      rollback: async () => {},
      request: () => ({}),
    };
    const execSp = jest
      .fn()
      .mockResolvedValueOnce({ recordsets: [[{ RecvSeq: 777, RecvNo: 'SI-777', Result: null }]] })
      .mockResolvedValueOnce({ recordsets: [[]] });
    const repo = new ReceptionWriteRepository({ getPool: () => ({}) } as any, {
      execSp,
      _mkTx: () => fakeTx,
    });

    await repo.write(
      {
        ...baseInput,
        suffName: '본체',
        hogi: 'A-12호기',
        workOilCapa1: 12.5,
        accGasPress: 3.2,
        useTime: '1200',
        zipCD: '06236',
      },
      { rollbackOnly: true },
    );

    // 여전히 2단(ItemSave 없음)
    expect(execSp.mock.calls.map((c: any) => c[1])).toEqual([
      'evdm_SSIASCustRecvCheck',
      'evdm_SSIASCustRecvSave',
    ]);
    const saveXml = execSp.mock.calls[1][2].find((i: any) => i.name === 'xmlDocument').value;
    expect(saveXml).toContain('<SuffName>본체</SuffName>');
    expect(saveXml).toContain('<Hogi>A-12호기</Hogi>');
    expect(saveXml).toContain('<WorkOilCapa1>12.5</WorkOilCapa1>');
    expect(saveXml).toContain('<AccGasPress>3.2</AccGasPress>');
    expect(saveXml).toContain('<UseTime>1200</UseTime>');
    expect(saveXml).toContain('<ZipCD>06236</ZipCD>');
    // ★계약 전환(게이트 개방 전 검토): 미지정 필드도 원화면과 동일하게 0/'' 로 항상 직렬화
    //   (운영 실측 — 원화면 저장분 NULL 0건. NULL 을 남기면 데이터 표현 불일치)
    expect(saveXml).toContain('<ReliefPress>0</ReliefPress>');
  });

  // R5 — 마스터 확장(메모/신품교체/작업점·접수형태·보증형태/일자/원천연결) DataBlock1 반영 검증.
  it('R5 확장 필드가 DataBlock1(Save XML)에 실리고, EXEC 는 여전히 Check→Save 2단', async () => {
    const fakeTx: any = {
      begin: async () => {},
      commit: async () => {},
      rollback: async () => {},
      request: () => ({}),
    };
    const execSp = jest
      .fn()
      .mockResolvedValueOnce({ recordsets: [[{ RecvSeq: 888, RecvNo: 'SI-888', Result: null }]] })
      .mockResolvedValueOnce({ recordsets: [[]] });
    const repo = new ReceptionWriteRepository({ getPool: () => ({}) } as any, {
      execSp,
      _mkTx: () => fakeTx,
    });

    await repo.write(
      {
        ...baseInput,
        asCheck: '점검내용 메모',
        researchComment: '연구소 의견',
        qcComment: 'QC 의견',
        branchComment: '지점 의견',
        confComment: '결재사유',
        workProcAreaCd: 2000025001,
        asProcCd: 2000023001,
        umGuarantType: 2000098001,
        buyerSellDate: '20260101',
        failDate: '20260801',
        claimedDate: '20260802',
        buyerCustSeq: 555,
      },
      { rollbackOnly: true },
    );

    expect(execSp.mock.calls.map((c: any) => c[1])).toEqual([
      'evdm_SSIASCustRecvCheck',
      'evdm_SSIASCustRecvSave',
    ]);
    const saveXml = execSp.mock.calls[1][2].find((i: any) => i.name === 'xmlDocument').value;
    expect(saveXml).toContain('<ASCheck>점검내용 메모</ASCheck>');
    expect(saveXml).toContain('<ResearchComment>연구소 의견</ResearchComment>');
    expect(saveXml).toContain('<QCComment>QC 의견</QCComment>');
    expect(saveXml).toContain('<BranchComment>지점 의견</BranchComment>');
    expect(saveXml).toContain('<ConfComment>결재사유</ConfComment>');
    expect(saveXml).toContain('<WorkProcAreaCd>2000025001</WorkProcAreaCd>');
    expect(saveXml).toContain('<ASProcCd>2000023001</ASProcCd>');
    expect(saveXml).toContain('<UMGuarantType>2000098001</UMGuarantType>');
    expect(saveXml).toContain('<BuyerSellDate>20260101</BuyerSellDate>');
    expect(saveXml).toContain('<FailDate>20260801</FailDate>');
    expect(saveXml).toContain('<ClaimedDate>20260802</ClaimedDate>');
    expect(saveXml).toContain('<BuyerCustSeq>555</BuyerCustSeq>');
    // ★계약 전환: 미지정 원천연결 필드도 0 으로 항상 직렬화(원화면 동일 — 운영 실측)
    expect(saveXml).toContain('<SourceKeySeq>0</SourceKeySeq>');
    // 입력 UI 없는 바인딩 4종도 상수 직렬화(원화면 항상 채움 실측)
    expect(saveXml).toContain('<WorkArea></WorkArea>');
    expect(saveXml).toContain('<BSSeq>0</BSSeq>');
  });

  // R5 — 문자 상한(운영 max_chars 실측) 초과는 OPENXML 무예외 절단 전에 400 으로 차단.
  it('max_chars 초과(serialNo 21자) 시 트랜잭션 진입 전 즉시 throw, execSp 미호출', async () => {
    const execSp = jest.fn();
    const repo = new ReceptionWriteRepository({ getPool: () => ({}) } as any, {
      execSp,
      _mkTx: () => ({}) as any,
    });

    await expect(
      repo.write({ ...baseInput, serialNo: 'X'.repeat(21) }, {}),
    ).rejects.toThrow(/입력 길이 초과: serialNo/);
    expect(execSp).not.toHaveBeenCalled();
  });

  it('Check 차단(Result에 실제 검증 메시지)이면 Save 호출 없이 throw', async () => {
    const fakeTx: any = {
      begin: async () => {},
      commit: async () => {},
      rollback: async () => {},
      request: () => ({}),
    };
    const execSp = jest.fn().mockResolvedValueOnce({
      recordsets: [[{ RecvSeq: 0, RecvNo: '', Result: '필수입력 항목을 입력하지 않았습니다.' }]],
    });
    const repo = new ReceptionWriteRepository({ getPool: () => ({}) } as any, {
      execSp,
      _mkTx: () => fakeTx,
    });

    await expect(repo.write(baseInput, {})).rejects.toThrow(/검증 실패/);
    expect(execSp).toHaveBeenCalledTimes(1);
  });

  // E2 개방 전 수정 FIX2(감사 귀속) — 세션 userSeq를 stdIn UserSeq에 반영.
  it('userSeq 지정 시 stdIn의 UserSeq에 반영, 미지정 시 0(기존 동작)', async () => {
    const fakeTx: any = {
      begin: async () => {},
      commit: async () => {},
      rollback: async () => {},
      request: () => ({}),
    };
    const execSp = jest
      .fn()
      .mockResolvedValue({ recordsets: [[{ RecvSeq: 999, RecvNo: 'SI-999', Result: null }]] });
    const repo = new ReceptionWriteRepository({ getPool: () => ({}) } as any, {
      execSp,
      _mkTx: () => fakeTx,
    });

    await repo.write({ ...baseInput, userSeq: 4321 }, { rollbackOnly: true });
    const userSeqCheck = execSp.mock.calls[0][2].find((i: any) => i.name === 'UserSeq').value;
    expect(userSeqCheck).toBe(4321);

    execSp.mockClear();
    await repo.write(baseInput, { rollbackOnly: true });
    const userSeqDefault = execSp.mock.calls[0][2].find((i: any) => i.name === 'UserSeq').value;
    expect(userSeqDefault).toBe(0);
  });

  // ── U/D 확장(2026-08-23 정밀 재감사: Save D 분기 별칭 실측·Check D 차단 검증) ──
  it("U: Check→Save 2단 유지, 채번 스킵(입력 키 사용), 봉투 WorkingTag='U'+키 포함", async () => {
    const fakeTx: any = { begin: async () => {}, commit: async () => {}, rollback: async () => {}, request: () => ({}) };
    const execSp = jest.fn().mockResolvedValue({ recordsets: [[{ Result: null }]] });
    const repo = new ReceptionWriteRepository({ getPool: () => ({}) } as any, { execSp, _mkTx: () => fakeTx });

    const r = await repo.write(
      { ...baseInput, workingTag: 'U', recvSeq: 777, recvNo: 'AS777' },
      { rollbackOnly: true },
    );

    expect(execSp.mock.calls.map((c: any) => c[1])).toEqual([
      'evdm_SSIASCustRecvCheck',
      'evdm_SSIASCustRecvSave',
    ]);
    const checkXml = execSp.mock.calls[0][2].find((i: any) => i.name === 'xmlDocument').value;
    expect(checkXml).toContain('<WorkingTag>U</WorkingTag>');
    expect(checkXml).toContain('<RecvSeq>777</RecvSeq>');
    expect(checkXml).toContain('<RecvNo>AS777</RecvNo>');
    const tagParam = execSp.mock.calls[0][2].find((i: any) => i.name === 'WorkingTag').value;
    expect(tagParam).toBe('U');
    expect(r).toEqual({ recvSeq: 777, recvNo: 'AS777' });
  });

  it("D: 키 봉투만으로 Check(차단검증)→Save, recvSeq=0 이면 400(Check 의 A 강제전환 함정 차단)", async () => {
    const fakeTx: any = { begin: async () => {}, commit: async () => {}, rollback: async () => {}, request: () => ({}) };
    const execSp = jest.fn().mockResolvedValue({ recordsets: [[{ Result: null }]] });
    const repo = new ReceptionWriteRepository({ getPool: () => ({}) } as any, { execSp, _mkTx: () => fakeTx });

    await repo.write({ workingTag: 'D', recvSeq: 777 } as any, { rollbackOnly: true });
    const delXml = execSp.mock.calls[0][2].find((i: any) => i.name === 'xmlDocument').value;
    expect(delXml).toContain('<WorkingTag>D</WorkingTag>');
    expect(delXml).toContain('<RecvSeq>777</RecvSeq>');
    expect(delXml).not.toContain('<CustSeq>'); // 키 봉투만

    // recvSeq 미지정/0 — Check 가 WorkingTag 를 'A' 로 강제 전환해 신규 INSERT 로 뒤바뀌는
    // 함정(원문 실측) → 리포지토리가 선차단
    await expect(repo.write({ workingTag: 'D' } as any, {})).rejects.toThrow(/recvSeq/);
    await expect(repo.write({ workingTag: 'D', recvSeq: 0 } as any, {})).rejects.toThrow(/recvSeq/);
  });

  it('D: Check 차단(연결 처리 존재 메시지) 시 Save 미호출', async () => {
    const fakeTx: any = { begin: async () => {}, commit: async () => {}, rollback: async () => {}, request: () => ({}) };
    const execSp = jest.fn().mockResolvedValueOnce({
      recordsets: [[{ Result: '정비 처리 내역이 존재하여 삭제할 수 없습니다.' }]],
    });
    const repo = new ReceptionWriteRepository({ getPool: () => ({}) } as any, { execSp, _mkTx: () => fakeTx });

    await expect(repo.write({ workingTag: 'D', recvSeq: 777 } as any, {})).rejects.toThrow(/삭제 검증 실패/);
    expect(execSp).toHaveBeenCalledTimes(1);
  });

  it('필수 필드(custSeq) 누락 시 트랜잭션 진입 전 즉시 throw, execSp 미호출', async () => {
    const fakeTx: any = {
      begin: async () => {},
      commit: async () => {},
      rollback: async () => {},
      request: () => ({}),
    };
    const execSp = jest.fn();
    const repo = new ReceptionWriteRepository({ getPool: () => ({}) } as any, {
      execSp,
      _mkTx: () => fakeTx,
    });
    const { custSeq, ...rest } = baseInput;

    await expect(repo.write(rest as any, {})).rejects.toThrow(/필수 필드 누락/);
    expect(execSp).not.toHaveBeenCalled();
  });
});
