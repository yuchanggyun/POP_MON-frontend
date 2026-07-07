import { toLookupItem } from './pop-proc-flow.util';

describe('pop-proc-flow.util', () => {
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
