import { toLookupItem, isYmRangeInverted } from './pop-proc-flow.util';

describe('pop-proc-flow.util', () => {
  // 역전 범위는 SP에서 조용히 0행이 되므로 호출 전에 걸러야 한다 (스펙 §7)
  describe('isYmRangeInverted', () => {
    it('시작월이 종료월보다 뒤면 역전으로 본다', () => {
      expect(isYmRangeInverted('202607', '202606')).toBe(true);
    });

    it('연도가 넘어가는 역전도 잡는다', () => {
      expect(isYmRangeInverted('202601', '202512')).toBe(true);
    });

    it('정상 범위는 통과시킨다', () => {
      expect(isYmRangeInverted('202606', '202607')).toBe(false);
    });

    it('같은 달(단월 조회)은 역전이 아니다', () => {
      expect(isYmRangeInverted('202602', '202602')).toBe(false);
    });

    it('한쪽만 지정한 반열림 범위는 역전 판정 대상이 아니다', () => {
      expect(isYmRangeInverted('202607', undefined)).toBe(false);
      expect(isYmRangeInverted(undefined, '202601')).toBe(false);
    });

    it('둘 다 비면 최근 1년 폴백이므로 역전이 아니다', () => {
      expect(isYmRangeInverted('', '')).toBe(false);
      expect(isYmRangeInverted(undefined, undefined)).toBe(false);
    });
  });

  describe('toLookupItem', () => {
    it('이름이 있으면 그대로 사용한다', () => {
      expect(toLookupItem({ Seq: 2002042, Name: '굴절붐차' })).toEqual({
        seq: 2002042,
        name: '굴절붐차',
      });
    });

    it('이름 NULL이면 seq 문자열로 대체한다 (마스터 미등록 실적 노출 보장)', () => {
      expect(toLookupItem({ Seq: 2002208, Name: null })).toEqual({
        seq: 2002208,
        name: '2002208',
      });
    });

    it('공백뿐인 이름도 seq 문자열로 대체한다', () => {
      expect(toLookupItem({ Seq: 7, Name: '   ' })).toEqual({ seq: 7, name: '7' });
    });

    it('이름 앞뒤 공백은 제거한다', () => {
      expect(toLookupItem({ Seq: 1, Name: ' BREAKER ' })).toEqual({
        seq: 1,
        name: 'BREAKER',
      });
    });
  });
});
