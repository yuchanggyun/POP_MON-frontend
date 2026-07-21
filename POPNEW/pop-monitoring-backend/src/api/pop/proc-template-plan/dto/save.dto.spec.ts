import { validateSaveRows } from './save.dto';

describe('proc-template-plan save.dto', () => {
  const ok = {
    TemplateSeq: 33, TemplatProcNo: '1', ProcTypeSeq: 55, ProcTypeProcNo: '1', ProcSeq: 7,
    ProcLocSeq: 12, WorkStrDay: '1', WorkStrTime: '0900', WorkEndDay: '2', WorkEndTime: '1800', WorkerQty: 3,
  };

  it('정상 행: 편집5필드+PK5키 통과, WorkStrDay 문자열 보존', () => {
    const out = validateSaveRows([ok]);
    expect(out).toHaveLength(1);
    expect(out[0].WorkStrDay).toBe('1');
    expect(out[0].WorkerQty).toBe(3);
  });

  it('ProcTypeSeq<=0 행은 제외(서버 사일런트 드롭 선반영)', () => {
    const out = validateSaveRows([ok, { ...ok, ProcTypeSeq: 0 }, { ...ok, ProcTypeSeq: -1 }]);
    expect(out).toHaveLength(1);
  });

  it('PK 키(TemplateSeq/ProcSeq int) 누락/0이면 거부', () => {
    expect(() => validateSaveRows([{ ...ok, TemplateSeq: 0 }])).toThrow(/TemplateSeq/);
    expect(() => validateSaveRows([{ ...ok, ProcSeq: 0 }])).toThrow(/ProcSeq/);
  });

  it('TemplatProcNo/ProcTypeProcNo(nvarchar PK)는 빈문자 거부', () => {
    expect(() => validateSaveRows([{ ...ok, TemplatProcNo: '' }])).toThrow(/TemplatProcNo/);
  });

  it('WorkStrDay는 자유 문자열(날짜 아님) — 빈값·임의문자 허용', () => {
    expect(validateSaveRows([{ ...ok, WorkStrDay: '' }])[0].WorkStrDay).toBe('');
    expect(validateSaveRows([{ ...ok, WorkStrDay: '3' }])[0].WorkStrDay).toBe('3');
  });

  it('WorkerQty 숫자 강제(NaN→0)', () => {
    expect(validateSaveRows([{ ...ok, WorkerQty: 'x' }])[0].WorkerQty).toBe(0);
  });

  it('배열 아니면 거부', () => {
    expect(() => validateSaveRows({} as unknown)).toThrow(/배열/);
  });
});
