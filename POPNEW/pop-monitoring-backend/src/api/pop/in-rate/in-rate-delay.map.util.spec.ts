import { mapDelayRow } from './in-rate-delay.map.util';

describe('in-rate-delay.map.util', () => {
  const dbRow = {
    ModelSeq: 20012324,
    ModelName: 'ERL35C ',
    SerialNo: '2026_001 ',
    ProcTypeName: 'FE_사다리 사다리제관_53C ',
    ItemSeq: 15767,
    ItemNo: '1E22-0249',
    ItemName: 'WASHER',
    NeedQty: 4,
    DelvQty: 1.00001,
    DelvInQty: 0,
    OutQty: 0,
    FlowSrt: '20260612',
    FlowEnd: '20260626',
    DelayDays: 31,
  };

  it('트림·반올림·부족수량(소요-입고)을 산출한다', () => {
    const row = mapDelayRow(dbRow);
    expect(row.serialNo).toBe('2026_001');
    expect(row.modelName).toBe('ERL35C');
    expect(row.procTypeName).toBe('FE_사다리 사다리제관_53C');
    expect(row.delvQty).toBe(1);
    expect(row.shortQty).toBe(4); // 4 - 0
    expect(row.delayDays).toBe(31);
    expect(row.flowSrt).toBe('20260612');
  });

  it('널/누락 필드는 0 또는 빈 문자열로 방어한다', () => {
    const row = mapDelayRow({
      ...dbRow,
      ItemNo: null,
      ItemName: null,
      OutQty: null,
      DelayDays: null,
    });
    expect(row.itemNo).toBe('');
    expect(row.itemName).toBe('');
    expect(row.outQty).toBe(0);
    expect(row.delayDays).toBe(0);
  });

  it('입고 초과(음수 부족)는 0으로 하한 처리한다', () => {
    const row = mapDelayRow({ ...dbRow, DelvInQty: 5 });
    expect(row.shortQty).toBe(0);
  });
});
