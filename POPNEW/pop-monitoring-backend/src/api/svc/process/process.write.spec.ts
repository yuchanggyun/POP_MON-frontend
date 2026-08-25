import { ProcessWriteRepository, ProcessWriteInput } from './process.write.repository';

/**
 * P5 — 서비스처리 저장 다단 체인 유닛. 원화면 Save 버튼 실측 순서(2026-08-06~07 db206
 * READ-ONLY discovery)를 검증한다: 헤더 Check→ConfirmDelete→Save→ConfirmCreate →
 * 그리드별 Check→Save(@ServiceSeq 스텝별 상이). 상세 근거는 write repository 클래스 주석.
 */
const baseInput: ProcessWriteInput = {
  custSeq: 127933,
  recvSeq: 46584,
  procState: 8905001,
  procDate: '20260807',
  procTitme: '0900',
  procDeptSeq: 885,
  procEmpSeq: 140,
  itemSeq: 1032226,
  serialNo: '0017',
  ashClass: 10010001,
  asmClass: 89017001,
  aslClass: 89018001,
  errHClass: 10013001,
  errMClass: 10014001,
  errLClass: 10015001,
  asState: '현상',
  asCause: '원인',
  asMeasure: '대책',
  asWorkList: '작업내용',
};

function mkRepo(execSp: jest.Mock) {
  const fakeTx: any = {
    begin: async () => {},
    commit: async () => {},
    rollback: async () => {},
    request: () => ({}),
  };
  return new ProcessWriteRepository({ getPool: () => ({}) } as any, {
    execSp,
    _mkTx: () => fakeTx,
  });
}

const checkOk = { recordsets: [[{ ProcSeq: 555, ProcNo: 'SI-P555', Result: null }]] };
const passOk = { recordsets: [[{ Result: null }]] };

describe('ProcessWriteRepository.write', () => {
  it('헤더만: Check→ConfirmDelete→Save→ConfirmCreate 4-EXEC, @ServiceSeq=2000177/2609 교차', async () => {
    const execSp = jest.fn().mockResolvedValue(passOk).mockResolvedValueOnce(checkOk);
    const repo = mkRepo(execSp);

    const r = await repo.write(baseInput, { rollbackOnly: true });

    expect(execSp.mock.calls.map((c: any) => c[1])).toEqual([
      'EVDM_SSIASCustProcCheck',
      '_SCOMConfirmDelete',
      'EVDM_SSIASCustProcSave',
      '_SCOMConfirmCreate',
    ]);
    const svcOf = (i: number) =>
      execSp.mock.calls[i][2].find((p: any) => p.name === 'ServiceSeq').value;
    expect([svcOf(0), svcOf(1), svcOf(2), svcOf(3)]).toEqual([2000177, 2609, 2000177, 2609]);
    // Confirm 봉투: TableName + CfmSeq=채번 ProcSeq
    const confirmXml = execSp.mock.calls[1][2].find((p: any) => p.name === 'xmlDocument').value;
    expect(confirmXml).toContain('<TableName>_TSIASCustProc</TableName>');
    expect(confirmXml).toContain('<CfmSeq>555</CfmSeq>');
    // Check 봉투: DataSeq=1 필수(처리 채번식 ProcSeq=@Seq+DataSeq — dev71 실증)
    const checkXml = execSp.mock.calls[0][2].find((p: any) => p.name === 'xmlDocument').value;
    expect(checkXml).toContain('<DataSeq>1</DataSeq>');
    // Save 봉투: 채번 반영 + ProcPhoto NOT NULL 방어('' 필수)
    const saveXml = execSp.mock.calls[2][2].find((p: any) => p.name === 'xmlDocument').value;
    expect(saveXml).toContain('<ProcSeq>555</ProcSeq>');
    expect(saveXml).toContain('<ProcNo>SI-P555</ProcNo>');
    expect(saveXml).toContain('<ProcPhoto></ProcPhoto>');
    // ★계약 전환(게이트 개방 전 검토): 미지정 확장필드도 원화면과 동일하게 0/'' 항상 직렬화
    expect(saveXml).toContain('<RepairTime>0</RepairTime>');
    expect(saveXml).toContain('<InvoiceNoCom></InvoiceNoCom>');
    expect(saveXml).toContain('<LotNo></LotNo>');
    expect(saveXml).toContain('<FileSeq>0</FileSeq>');
    expect(r).toEqual({ procSeq: 555, procNo: 'SI-P555' });
  });

  it('투입자재+부대비매출: 같은 Item SP를 @2000175→@2000210 으로, ProcItemSeq 통합 채번', async () => {
    const execSp = jest.fn().mockResolvedValue(passOk).mockResolvedValueOnce(checkOk);
    const repo = mkRepo(execSp);
    const row = {
      costType: 8907001,
      itemSeq: 1,
      unitSeq: 2,
      qty: 1,
      chargeType: 1061001,
      currSeq: 1,
      price: 1000,
      curAmt: 1000,
      curVat: 100,
      totalAmt: 1100,
      vatRate: 10,
      isInclusedVAT: 0,
    };

    await repo.write(
      { ...baseInput, materials: [row, row], expenses: [row] },
      { rollbackOnly: true },
    );

    const names = execSp.mock.calls.map((c: any) => c[1]);
    expect(names).toEqual([
      'EVDM_SSIASCustProcCheck',
      '_SCOMConfirmDelete',
      'EVDM_SSIASCustProcSave',
      '_SCOMConfirmCreate',
      'EVDM_SSIASCustProcItemCheck',
      'EVDM_SSIASCustProcItemSave',
      'EVDM_SSIASCustProcItemCheck',
      'EVDM_SSIASCustProcItemSave',
    ]);
    const svcOf = (i: number) =>
      execSp.mock.calls[i][2].find((p: any) => p.name === 'ServiceSeq').value;
    expect([svcOf(4), svcOf(5), svcOf(6), svcOf(7)]).toEqual([2000175, 2000175, 2000210, 2000210]);
    // 투입자재 1,2 → 부대비매출 3 (통합 채번 — 같은 테이블 PK 충돌 방지)
    const matXml = execSp.mock.calls[5][2].find((p: any) => p.name === 'xmlDocument').value;
    expect(matXml).toContain('<ProcItemSeq>1</ProcItemSeq>');
    expect(matXml).toContain('<ProcItemSeq>2</ProcItemSeq>');
    const expXml = execSp.mock.calls[7][2].find((p: any) => p.name === 'xmlDocument').value;
    expect(expXml).toContain('<ProcItemSeq>3</ProcItemSeq>');
    expect(expXml).not.toContain('<ProcItemSeq>1</ProcItemSeq>');
    // ★Dom* 는 원화면이 항상 0 저장(운영 400행 실측) — 미지정도 0 직렬화
    expect(matXml).toContain('<DomAmt>0</DomAmt>');
    expect(matXml).toContain('<DomVat>0</DomVat>');
  });

  it('작업시간/부대비매입/품질관리: 각 @ServiceSeq·봉투(DataBlock9 포함) 검증', async () => {
    const execSp = jest.fn().mockResolvedValue(passOk).mockResolvedValueOnce(checkOk);
    const repo = mkRepo(execSp);

    await repo.write(
      {
        ...baseInput,
        works: [
          {
            workEmpSeq: 140,
            workDateTo: '20260807',
            workDateFr: '20260807',
            workTimeTo: '0900',
            workTimeFr: '1800',
            manWork: 1,
            manWorkUnit: 10016001,
            itemSeq: 164103, // 작업명 — ExtraData NOT NULL(실측)이라 행 필수
          },
        ],
        buys: [
          {
            custSeq: 999,
            costType: 8907002,
            itemSeq: 1,
            unitSeq: 2,
            qty: 1,
            chargeType: 1061001,
            currSeq: 1,
            price: 500,
            curAmt: 500,
            curVat: 50,
            totalAmt: 550,
            vatRate: 10,
            isInclusedVAT: 0,
          },
        ],
        qcs: [{ isFin: 1070001, qcCustSeq: 777, claimContents: '불량' }],
      },
      { rollbackOnly: true },
    );

    const names = execSp.mock.calls.map((c: any) => c[1]);
    expect(names.slice(4)).toEqual([
      'EVDM_SSIASCustProcWorkCheck',
      'EVDM_SSIASCustProcWorkSave',
      'EVDM_SSIASCustProcItemBuyCheck',
      'EVDM_SSIASCustProcItemBuySave',
      'evdm_SSIASCustProcQcCheck',
      'evdm_SSIASCustProcQcSave',
    ]);
    const svcOf = (i: number) =>
      execSp.mock.calls[i][2].find((p: any) => p.name === 'ServiceSeq').value;
    expect([svcOf(4), svcOf(6), svcOf(8)]).toEqual([2000176, 2000357, 2000410]);
    // 부대비매입 거래처는 헤더가 아니라 행 거래처
    const buyXml = execSp.mock.calls[7][2].find((p: any) => p.name === 'xmlDocument').value;
    expect(buyXml).toContain('<CustSeq>999</CustSeq>');
    // 품질관리는 DataBlock9 봉투
    const qcXml = execSp.mock.calls[9][2].find((p: any) => p.name === 'xmlDocument').value;
    expect(qcXml).toContain('<DataBlock9>');
    expect(qcXml).toContain('<ProcQcSeq>1</ProcQcSeq>');
  });

  // ── U/D 확장(2026-08-23 실측: 원화면 Del=헤더 체인 단일 스텝·자식 4종 A/U/D 분기) ──
  it("D: 헤더 체인만 4-EXEC(Check→ConfirmDelete→Save→ConfirmCreate), 키 봉투 WorkingTag='D'", async () => {
    const execSp = jest.fn().mockResolvedValue(passOk);
    const repo = mkRepo(execSp);

    const r = await repo.write(
      { workingTag: 'D', procSeq: 888, materials: [{} as any] } as any,
      { rollbackOnly: true },
    );

    expect(execSp.mock.calls.map((c: any) => c[1])).toEqual([
      'EVDM_SSIASCustProcCheck',
      '_SCOMConfirmDelete',
      'EVDM_SSIASCustProcSave',
      '_SCOMConfirmCreate',
    ]);
    const delXml = execSp.mock.calls[0][2].find((p: any) => p.name === 'xmlDocument').value;
    expect(delXml).toContain('<WorkingTag>D</WorkingTag>');
    expect(delXml).toContain('<ProcSeq>888</ProcSeq>');
    expect(delXml).not.toContain('<CustSeq>');
    expect(r).toEqual({ procSeq: 888, procNo: '' });
    // procSeq 누락 차단
    await expect(repo.write({ workingTag: 'D' } as any, {})).rejects.toThrow(/procSeq/);
  });

  it('U: 채번 스킵(입력 키), 자식 행별 rowSeq/workingTag 반영 — rowSeq 누락 시 400', async () => {
    const execSp = jest.fn().mockResolvedValue(passOk);
    const repo = mkRepo(execSp);
    const row = {
      costType: 8907001, itemSeq: 1, unitSeq: 2, qty: 1, chargeType: 1061001, currSeq: 1,
      price: 1000, curAmt: 1000, curVat: 100, totalAmt: 1100, vatRate: 10, isInclusedVAT: 0,
    };

    await repo.write(
      {
        ...baseInput,
        workingTag: 'U',
        procSeq: 888,
        procNo: 'AS888',
        materials: [
          { ...row, workingTag: 'U', rowSeq: 2 },
          { ...row, workingTag: 'D', rowSeq: 5 },
          { ...row, workingTag: 'A', rowSeq: 7 },
        ],
      },
      { rollbackOnly: true },
    );

    const headerXml = execSp.mock.calls[0][2].find((p: any) => p.name === 'xmlDocument').value;
    expect(headerXml).toContain('<WorkingTag>U</WorkingTag>');
    expect(headerXml).toContain('<ProcSeq>888</ProcSeq>');
    expect(headerXml).toContain('<ProcNo>AS888</ProcNo>');
    const itemXml = execSp.mock.calls[5][2].find((p: any) => p.name === 'xmlDocument').value;
    expect(itemXml).toContain('<WorkingTag>U</WorkingTag><Status>0</Status><ProcSeq>888</ProcSeq>');
    expect(itemXml).toContain('<ProcItemSeq>2</ProcItemSeq>');
    expect(itemXml).toContain('<WorkingTag>D</WorkingTag>');
    expect(itemXml).toContain('<ProcItemSeq>5</ProcItemSeq>');
    expect(itemXml).toContain('<WorkingTag>A</WorkingTag>');
    expect(itemXml).toContain('<ProcItemSeq>7</ProcItemSeq>');

    // U 모드 자식 rowSeq 누락 → 400
    await expect(
      repo.write(
        { ...baseInput, workingTag: 'U', procSeq: 888, procNo: 'AS888', materials: [row] },
        {},
      ),
    ).rejects.toThrow(/rowSeq/);
  });

  it("U 패스스루: procPhoto/fileSeq/remark 로드값이 헤더 봉투에 실린다(미지정 시 A 계약 ''/0 유지)", async () => {
    // Save SP U 분기는 ProcPhoto/FileSeq/Remark 를 XML 값으로 무조건 덮어쓴다(2026-08-25 실측)
    // — 운영 FileSeq≠0 6,853건·Remark 비공백 33,133건이라 패스스루 누락은 실데이터 소실이다.
    const execSp = jest.fn().mockResolvedValue(passOk);
    const repo = mkRepo(execSp);

    await repo.write(
      {
        ...baseInput,
        workingTag: 'U',
        procSeq: 888,
        procNo: 'AS888',
        remark: '기존 비고',
        procPhoto: 'photo/2020/img.jpg',
        fileSeq: 4321,
      },
      { rollbackOnly: true },
    );
    const saveXml = execSp.mock.calls[2][2].find((p: any) => p.name === 'xmlDocument').value;
    expect(saveXml).toContain('<Remark>기존 비고</Remark>');
    expect(saveXml).toContain('<ProcPhoto>photo/2020/img.jpg</ProcPhoto>');
    expect(saveXml).toContain('<FileSeq>4321</FileSeq>');

    // 신규(A)는 기존 계약 그대로 — 미지정이면 ''/0 직렬화(원화면 신규 실측)
    execSp.mockClear();
    execSp.mockResolvedValue(passOk).mockResolvedValueOnce(checkOk);
    await repo.write(baseInput, { rollbackOnly: true });
    const newXml = execSp.mock.calls[2][2].find((p: any) => p.name === 'xmlDocument').value;
    expect(newXml).toContain('<ProcPhoto></ProcPhoto>');
    expect(newXml).toContain('<FileSeq>0</FileSeq>');
  });

  it('헤더 Check 차단(Result 메시지) 시 이후 EXEC 없음', async () => {
    const execSp = jest.fn().mockResolvedValueOnce({
      recordsets: [[{ ProcSeq: 0, ProcNo: '', Result: '필수입력 항목을 입력하지 않았습니다.' }]],
    });
    const repo = mkRepo(execSp);

    await expect(repo.write(baseInput, {})).rejects.toThrow(/검증 실패/);
    expect(execSp).toHaveBeenCalledTimes(1);
  });

  it('필수 누락(recvSeq)·길이 초과(serialNo 21자) 는 트랜잭션 진입 전 400', async () => {
    const execSp = jest.fn();
    const repo = mkRepo(execSp);
    const { recvSeq, ...rest } = baseInput;

    await expect(repo.write(rest as any, {})).rejects.toThrow(/필수 필드 누락: recvSeq/);
    await expect(
      repo.write({ ...baseInput, serialNo: 'X'.repeat(21) }, {}),
    ).rejects.toThrow(/입력 길이 초과: serialNo/);
    expect(execSp).not.toHaveBeenCalled();
  });
});
