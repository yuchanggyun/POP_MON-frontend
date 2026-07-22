import {
  buildVirtOrderNo,
  calcTotalWorkingMinutes,
  judgeProcMatch,
} from './pop-virt-work-entry.rules.util';

describe('buildVirtOrderNo', () => {
  it('ATT는 VAT+일자+4자리 순번', () => {
    expect(buildVirtOrderNo(4, '20260722', 1)).toBe('VAT202607220001');
    expect(buildVirtOrderNo(4, '20260722', 123)).toBe('VAT202607220123');
  });
  it('CP=VCP, FE=VFE', () => {
    expect(buildVirtOrderNo(2, '20260722', 7)).toBe('VCP202607220007');
    expect(buildVirtOrderNo(3, '20260722', 7)).toBe('VFE202607220007');
  });
  it('미지원 사업부는 throw', () => {
    expect(() => buildVirtOrderNo(9, '20260722', 1)).toThrow();
  });
});

describe('calcTotalWorkingMinutes', () => {
  it('점심 미교차: 0800~1130 = 210분', () => {
    expect(calcTotalWorkingMinutes('0800', '1130')).toBe(210);
  });
  it('점심(12~13시) 완전 포함: 0800~1700 = 540-60 = 480분', () => {
    expect(calcTotalWorkingMinutes('0800', '1700')).toBe(480);
  });
  it('점심 부분 교차(1230 종료): 0800~1230 = 270-30 = 240분', () => {
    expect(calcTotalWorkingMinutes('0800', '1230')).toBe(240);
  });
  it('종료<=시작이면 0', () => {
    expect(calcTotalWorkingMinutes('1300', '1300')).toBe(0);
    expect(calcTotalWorkingMinutes('1400', '1300')).toBe(0);
  });
});

describe('judgeProcMatch', () => {
  const P = (t: number, p: number) => ({ ProcTypeSeq: t, ProcSeq: p });
  it('전량 매칭', () => {
    const r = judgeProcMatch([P(262, 464)], [P(262, 464), P(263, 465)]);
    expect(r.fullMatch).toBe(true);
    expect(r.missing).toEqual([]);
  });
  it('불일치 공정 검출', () => {
    const r = judgeProcMatch([P(262, 464), P(999, 1)], [P(262, 464)]);
    expect(r.fullMatch).toBe(false);
    expect(r.missing).toEqual([P(999, 1)]);
  });
  it('가상 실적 0건이면 fullMatch=true (이관할 것이 없어도 매핑 자체는 허용)', () => {
    expect(judgeProcMatch([], [P(1, 1)]).fullMatch).toBe(true);
  });
});
