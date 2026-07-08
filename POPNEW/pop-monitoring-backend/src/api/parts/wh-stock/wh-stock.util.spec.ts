import { assembleStock } from './wh-stock.util';

describe('assembleStock', () => {
  it('RS1~4를 렌더 구조로 조립한다 (colIdx=RS1 배열 인덱스, cells는 RowIDX×ColIDX)', () => {
    const titles = [
      { Title: '입고', TitleSeq: 1, Title2: '구매입고', TitleSeq2: 8023001 },
      { Title: '출고', TitleSeq: -1, Title2: '생산출고', TitleSeq2: 8023011 },
    ];
    const fixed = [{
      RowIDX: 0, WHKindName: '일반창고', WHName: 'ATT자재', FunctionWHName: '', ItemName: '핀',
      ItemNo: 'AX1', Spec: 'S', UnitName: 'EA', AssetName: '상품', PrevQty: 1, InQty: 2, OutQty: 3,
      StockQty: 0, WHSeq: 10, FunctionWHSeq: 0, ItemSeq: 1001, UnitSeq: 5, AssetSeq: 2, IsUnitQry: '1',
      ItemClassSSeq: 0, ItemClassSName: 'AT COMMON', ItemClassMSeq: 0, ItemClassMName: '공통/미구분',
      ItemClassLSeq: 0, ItemClassLName: 'ATT 본사', SMPurKindName: '', CustSeq: 0, CustName: '',
      DateFr: '20110101', DateTo: '20260703', CategorySeq: 11, CategoryCode: 'A',
    }];
    const cells = [{ RowIDX: 0, ColIDX: 1, Qty: 3.5 }];
    const summary = [{ CategorySeq: 11, CategoryCode: 'A', ItemCount: 1, PrevQty: 1, InQty: 2, OutQty: 3, StockQty: 0 }];

    const r = assembleStock(titles, fixed, cells, summary);
    expect(r.columns).toEqual([
      { colIdx: 0, inOut: '입고', kindName: '구매입고' },
      { colIdx: 1, inOut: '출고', kindName: '생산출고' },
    ]);
    expect(r.rows[0].itemNo).toBe('AX1');
    expect(r.rows[0].categoryCode).toBe('A');
    expect(r.rows[0].cells).toEqual({ '1': 3.5 });
    expect(r.summary[0]).toEqual({ categorySeq: 11, categoryCode: 'A', itemCount: 1, prevQty: 1, inQty: 2, outQty: 3, stockQty: 0 });
  });

  it('결측 RS는 빈 배열로 조립된다', () => {
    const r = assembleStock(undefined, undefined, undefined, undefined);
    expect(r).toEqual({ columns: [], rows: [], summary: [] });
  });
});
