import { describe, expect, it } from 'vitest';
import { OUTSRC_PO_TERMS, t } from './terms';

/**
 * 외주 화면 발주 용어 — `/pop/order-entry`(사내 하도급법 대응)와 같은 어휘.
 * 업체가 두 화면에서 다른 말을 보면 안 된다(사용자 지시 2026-09-08).
 */
describe('외주 화면 발주 용어', () => {
  it('타이틀 — 외주·작업지시 어휘가 발주 어휘로 바뀐다', () => {
    expect(t('CP 붐제관 외주 페이지')).toBe('CP 붐제관 발주실적등록');
    expect(t('CP 붐제관 외주')).toBe('CP 붐제관 발주실적등록');
    expect(t('CP 붐제관 전체 공정진행현황')).toBe('CP 붐제관 발주 진행현황');
    expect(t('성현테크 · 제관 실적 입력')).toBe('성현테크 · 제관 발주실적 입력');
    expect(t('외주 실적 입력')).toBe('발주실적등록');
    expect(t('성현테크 · 붐제관 진행현황')).toBe('성현테크 · 붐제관 발주 진행현황');
  });

  it('버튼·상태 — 시작/종료/작업 → 착수/완료/발주·진행 (order-entry PO_TERMS 와 같은 방향)', () => {
    expect(t('시작')).toBe('착수');
    expect(t('종료')).toBe('완료');
    expect(t('재시작')).toBe('재착수');
    expect(t('작업중')).toBe('진행중');
    expect(t('작업완료')).toBe('완료');
    expect(t('작업중단')).toBe('중단');
    expect(t('자동종료')).toBe('자동완료');
    expect(t('작업구역')).toBe('발주구역');
    expect(t('최초시작일자')).toBe('최초착수일자');
    expect(t('최종종료일자')).toBe('최종완료일자');
  });

  it('문장 — 긴 문구가 단어 규칙보다 먼저 적용되고 재치환되지 않는다', () => {
    expect(t('진행 중인 작업지시가 없습니다.')).toBe('진행 중인 발주 건이 없습니다.');
    expect(t('공정 없음 — 작업지시를 선택하세요')).toBe('공정 없음 — 발주 건을 선택하세요');
    expect(t('이미 완료된 공정입니다. 다시 시작하시겠습니까?')).toBe('이미 완료된 공정입니다. 다시 착수하시겠습니까?');
    expect(t('계=계획 시작 / 시=실적 시작 / 종=실적 종료')).toBe('계=계획 착수 / 착=실적 착수 / 완=실적 완료');
  });

  it('데이터 값·무관 문구는 그대로다', () => {
    expect(t('CP_붐제관_절단')).toBe('CP_붐제관_절단');
    expect(t('기종별 단수')).toBe('기종별 단수');
    expect(t('진행현황')).toBe('진행현황');
    expect(t('')).toBe('');
  });

  it('사전은 자기 자신을 다시 치환하지 않는다(치환 결과에 원문 키가 남지 않음)', () => {
    for (const [, to] of OUTSRC_PO_TERMS) {
      expect(t(to)).toBe(to);
    }
  });
});
