import { validateBulkRows } from './item-category.util';

describe('validateBulkRows', () => {
  const itemsByNo = new Map<string, number[]>([
    ['AX000-2466A-1', [1001]],
    ['DUP-ITEM', [2001, 2002]], // 동일 품번 2품목(중복 매칭)
  ]);
  const categoriesByCode = new Map<string, number>([['A', 11], ['ST', 12]]);

  it('정상 행은 valid로 매핑된다', () => {
    const r = validateBulkRows([{ itemNo: 'AX000-2466A-1', categoryCode: 'a' }], itemsByNo, categoriesByCode);
    expect(r.valid).toEqual([{ line: 2, itemNo: 'AX000-2466A-1', itemSeq: 1001, categoryCode: 'A', categorySeq: 11 }]);
    expect(r.errors).toHaveLength(0);
  });

  it('품번 없음/코드 없음/품번 중복매칭/빈값을 사유별로 분류한다', () => {
    const r = validateBulkRows(
      [
        { itemNo: 'NO-SUCH', categoryCode: 'A' },
        { itemNo: 'AX000-2466A-1', categoryCode: 'X' },
        { itemNo: 'DUP-ITEM', categoryCode: 'A' },
        { itemNo: '', categoryCode: 'A' },
      ],
      itemsByNo, categoriesByCode,
    );
    expect(r.valid).toHaveLength(0);
    expect(r.errors.map((e) => e.reason)).toEqual(['품번없음', '코드없음', '품번중복매칭', '빈값']);
  });

  it('파일 내 같은 품번 재등장은 뒤 행이 파일내중복 에러', () => {
    const r = validateBulkRows(
      [
        { itemNo: 'AX000-2466A-1', categoryCode: 'A' },
        { itemNo: 'ax000-2466a-1 ', categoryCode: 'ST' },
      ],
      itemsByNo, categoriesByCode,
    );
    expect(r.valid).toHaveLength(1);
    expect(r.errors).toEqual([{ line: 3, itemNo: 'ax000-2466a-1', categoryCode: 'ST', reason: '파일내중복' }]);
  });
});
