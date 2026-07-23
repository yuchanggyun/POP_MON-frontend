import {
  buildProcessCostInquiryXml,
  normalizeQuery,
} from './process-cost-inquiry.util';

describe('normalizeQuery', () => {
  it('숫자 필드 공백/미지정을 0으로, 문자열 필드를 빈 문자열로 정규화한다', () => {
    const f = normalizeQuery({});
    expect(f.custSeq).toBe(0);
    expect(f.bizUnit).toBe(0);
    expect(f.empSeq).toBe(0);
    expect(f.procNo).toBe('');
    expect(f.includeCost).toBe('0');
  });

  it('includeCost는 "1"일 때만 활성화된다(그 외 값은 전부 0)', () => {
    expect(normalizeQuery({ includeCost: '1' }).includeCost).toBe('1');
    expect(normalizeQuery({ includeCost: 'x' }).includeCost).toBe('0');
    expect(normalizeQuery({}).includeCost).toBe('0');
  });

  it('주어진 일자범위는 그대로 유지한다', () => {
    const f = normalizeQuery({ procDateFr: '20260101', procDateTo: '20260131' });
    expect(f.procDateFr).toBe('20260101');
    expect(f.procDateTo).toBe('20260131');
  });
});

describe('buildProcessCostInquiryXml', () => {
  it('DataBlock2 봉투 안에 모든 필터 필드를 실어보낸다', () => {
    const f = normalizeQuery({ procNo: 'AS-1', itemNo: 'ITM-1' });
    const xml = buildProcessCostInquiryXml(f);
    expect(xml).toMatch(/^<ROOT><DataBlock2>.*<\/DataBlock2><\/ROOT>$/);
    expect(xml).toContain('<ProcNo>AS-1</ProcNo>');
    expect(xml).toContain('<ItemNo>ITM-1</ItemNo>');
    expect(xml).toContain('<ProcSeq>0</ProcSeq>');
    expect(xml).toContain('<InOutFlag>0</InOutFlag>');
  });

  it('XML 특수문자를 이스케이프해 SP 파싱 오류/주입을 방지한다', () => {
    const f = normalizeQuery({ procNo: `A&B<C>"D"'E'` });
    const xml = buildProcessCostInquiryXml(f);
    expect(xml).toContain('A&amp;B&lt;C&gt;&quot;D&quot;&apos;E&apos;');
    expect(xml).not.toContain('<C>'); // 원문 그대로 삽입되지 않았는지(태그 인젝션 방지) 확인
  });
});
