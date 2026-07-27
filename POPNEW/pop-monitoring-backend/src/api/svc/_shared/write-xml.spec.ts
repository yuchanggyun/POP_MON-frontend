import { buildRootXml, parseCheckOut } from './write-xml';

describe('buildRootXml', () => {
  it('DataBlock XML 조립 + escape', () => {
    const xml = buildRootXml({ DataBlock1: [{ CustName: 'A&B', Qty: 3 }] });
    expect(xml).toContain('<DataBlock1>');
    expect(xml).toContain('<CustName>A&amp;B</CustName>');
    expect(xml).toContain('<Qty>3</Qty>');
  });
});

describe('parseCheckOut', () => {
  it('Check 출력 첫 레코드에서 키 추출', () => {
    const rs: any = { recordsets: [[{ RecvSeq: 123, RecvNo: 'SI-1', Status: '0' }]] };
    expect(parseCheckOut(rs, ['RecvSeq', 'RecvNo'])).toEqual({ RecvSeq: 123, RecvNo: 'SI-1' });
  });
});
