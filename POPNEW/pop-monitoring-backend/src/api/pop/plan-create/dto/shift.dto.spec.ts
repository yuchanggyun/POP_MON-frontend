import { validateShiftRows } from './shift.dto';

describe('validateShiftRows(화면9 일정변경 — direct 쓰기)', () => {
  const db1 = { PoPProcSeq: 900, ProdPlanSeq: 100, AddDate: 3 };
  const db2 = { ...db1, PoPProcSerl: 2, ProcTypeSeq: 7 };
  it('DB1(일괄) 통과 + WorkingTag 빈문자열 주입(원본 태그 없는 선택행 재현)', () => {
    const r = validateShiftRows([db1], 'DB1');
    expect(r[0]).toMatchObject({ WorkingTag: '', CompanySeq: 1, AddDate: 3 });
  });
  it('AddDate=0 거부(mtd16_exec2/mtd18_exec1 재현)', () => {
    expect(() => validateShiftRows([{ ...db1, AddDate: 0 }], 'DB1')).toThrow();
  });
  it('AddDate<-60 거부(서버 조용한 클램프의 명시적 거부 — 결정 #3)', () => {
    expect(() => validateShiftRows([{ ...db1, AddDate: -61 }], 'DB1')).toThrow();
    expect(validateShiftRows([{ ...db1, AddDate: -60 }], 'DB1')).toHaveLength(1);
  });
  it('DB2(개별) 그룹헤더(PoPProcSerl=0 또는 ProcTypeSeq=0) 400 — direct 경로 서버가드 부재 보완', () => {
    expect(() => validateShiftRows([{ ...db2, PoPProcSerl: 0 }], 'DB2')).toThrow();
    expect(() => validateShiftRows([{ ...db2, ProcTypeSeq: 0 }], 'DB2')).toThrow();
  });
  it('PoPProcSeq<=0 거부(미저장 계획에 일정변경 불가)', () => {
    expect(() => validateShiftRows([{ ...db1, PoPProcSeq: 0 }], 'DB1')).toThrow();
  });
});
