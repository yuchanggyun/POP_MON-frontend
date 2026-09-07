import {
  buildVirtOrderNo,
  calcTotalWorkingMinutes,
  judgeProcMatch,
  MAP_BLOCKED_FACT_UNITS,
  mapBlockReason,
} from './pop-virt-work-entry.rules.util';

// 사용자 결정 ⑦ (2026-09-06 "CP 잠그자") — CP(FactUnit 2) 가상지시는 실테이블 매핑 금지.
// 근거: CP 제관 가상계획 v3 (지시 363·실적 4,420) 는 섀도 테이블이 정본이고, 붐조립(TS43) 실 POP 원장과
// 겹치는 호기가 있어 /map·/link-execute 로 실테이블에 이관하면 이중 원장이 된다.
// 되돌리기(D-6) 전제 "매핑 미실행" 을 이 규칙이 보장한다.
describe('mapBlockReason (사용자 결정 ⑦ CP 매핑 잠금)', () => {
  it('CP(2)는 사유 문자열을 돌려준다 — 실테이블 이관 금지', () => {
    const r = mapBlockReason(2);
    expect(r).toEqual(expect.any(String));
    expect(r).toMatch(/CP/);
    expect(r).toMatch(/매핑/);
  });
  it('FE(3)·ATT(4)는 null — 기존 동작 불변', () => {
    expect(mapBlockReason(3)).toBeNull();
    expect(mapBlockReason(4)).toBeNull();
  });
  it('차단 목록은 정확히 {2} 다 — 늘리거나 줄이면 결정 없이 바뀐 것', () => {
    expect([...MAP_BLOCKED_FACT_UNITS].sort()).toEqual([2]);
  });
  it('NaN·0·음수 같은 비정상 FactUnit 도 차단한다 — 헤더 읽기 실패를 통과로 바꾸지 않는다', () => {
    expect(mapBlockReason(Number.NaN)).toEqual(expect.any(String));
    expect(mapBlockReason(0)).toEqual(expect.any(String));
    expect(mapBlockReason(-1)).toEqual(expect.any(String));
  });
});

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
