import { isRoundingDustRow, mapDelayRow } from './in-rate-delay.map.util';

describe('in-rate-delay.map.util (입고 전용 3종)', () => {
  const dbRow = {
    ModelSeq: 20012324,
    ModelName: 'ERL35C ',
    SerialNo: '2026_001 ',
    SpecSeq: 2002041,
    SpecName: '사다리차 ',
    ProcTypeName: 'FE_사다리 사다리제관_53C ',
    ItemSeq: 15767,
    ItemNo: '1E22-0249',
    ItemName: 'WASHER',
    NeedQty: 4,
    DelvQty: 1.00001,
    DelvInQty: 0,
    FlowSrt: '20260612',
    FlowEnd: '20260626',
    DelayDays: 31,
    POReqQty: 4,
    POQty: 4,
    RequestDate: '20260522',
    ReqOverdueDays: 0,
  };

  it('트림·반올림·부족수량(소요-입고)·사양명을 산출한다', () => {
    const row = mapDelayRow(dbRow);
    expect(row.serialNo).toBe('2026_001');
    expect(row.modelName).toBe('ERL35C');
    expect(row.specSeq).toBe(2002041);
    expect(row.specName).toBe('사다리차');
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
      SpecName: null,
      DelayDays: null,
    });
    expect(row.itemNo).toBe('');
    expect(row.itemName).toBe('');
    expect(row.specName).toBe('');
    expect(row.delayDays).toBe(0);
  });

  it('입고 초과(음수 부족)는 0으로 하한 처리한다', () => {
    const row = mapDelayRow({ ...dbRow, DelvInQty: 5 });
    expect(row.shortQty).toBe(0);
  });

  describe('카테고리 분류 (입고 전용 3종)', () => {
    it('발주O & 입고 < 소요 → unreceived (미입고 — 납품 독촉)', () => {
      const row = mapDelayRow(dbRow); // POQty 4 > 0, DelvInQty 0 < 4
      expect(row.category).toBe('unreceived');
    });

    it('발주0 & 요청0 & 구매예정일 경과 → req_pending (예상 — 요청 미실시)', () => {
      const row = mapDelayRow({ ...dbRow, POQty: 0, POReqQty: 0, ReqOverdueDays: 12 });
      expect(row.category).toBe('req_pending');
      expect(row.reqOverdueDays).toBe(12);
    });

    it('발주0 & 요청O & 구매예정일 경과 → po_pending (예상 — 발주 미실시)', () => {
      const row = mapDelayRow({ ...dbRow, POQty: 0, POReqQty: 4, ReqOverdueDays: 3 });
      expect(row.category).toBe('po_pending');
      expect(row.reqOverdueDays).toBe(3);
    });

    it('발주0 이면 방어적으로 unreceived 로 분류하지 않는다', () => {
      const row = mapDelayRow({ ...dbRow, POQty: 0, POReqQty: 0, ReqOverdueDays: 0 });
      expect(row.category).not.toBe('unreceived');
    });

    it('반올림 잔여(입고부족 0) 행은 dust로 판정한다', () => {
      const dust = mapDelayRow({ ...dbRow, DelvInQty: 4 }); // 4-4=0
      expect(isRoundingDustRow(dust)).toBe(true);
      const real = mapDelayRow({ ...dbRow, DelvInQty: 1 }); // 4-1=3
      expect(isRoundingDustRow(real)).toBe(false);
    });
  });
});
