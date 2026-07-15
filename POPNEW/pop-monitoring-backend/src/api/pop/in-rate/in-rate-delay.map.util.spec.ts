import { isRoundingDustRow, mapDelayRow } from './in-rate-delay.map.util';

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
    // 2026-07-15 발주 단계 승계 (회사 룰: 미입고는 발주분만)
    POReqQty: 4,
    POQty: 4,
    RequestDate: '20260522',
    ReqOverdueDays: 0,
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

  describe('카테고리 분류 (2026-07-15 회사 룰: 발주 단계 반영 4종)', () => {
    it('발주O & 입고 < 소요 → unreceived (진짜 미입고 — 납품 독촉)', () => {
      const row = mapDelayRow(dbRow); // POQty 4 > 0, DelvInQty 0 < NeedQty 4
      expect(row.category).toBe('unreceived');
      expect(row.shortOutQty).toBe(4); // 불출 0 — 참고용 병행 산출
    });

    it('발주0 & 요청0 & 구매예정일 경과 → req_pending (미입고 예상 — 요청 미실시)', () => {
      const row = mapDelayRow({
        ...dbRow,
        POQty: 0,
        POReqQty: 0,
        ReqOverdueDays: 12,
      });
      expect(row.category).toBe('req_pending');
      expect(row.reqOverdueDays).toBe(12);
    });

    it('발주0 & 요청O & 구매예정일 경과 → po_pending (미입고 예상 — 발주 미실시)', () => {
      const row = mapDelayRow({
        ...dbRow,
        POQty: 0,
        POReqQty: 4,
        ReqOverdueDays: 3,
      });
      expect(row.category).toBe('po_pending');
      expect(row.reqOverdueDays).toBe(3);
    });

    it('발주0 이어도 구매예정일 미도래(경과<=0)면 미입고 예상 아님 — 발주분 판정으로 안 넘어감', () => {
      // 회사 룰: 예정일 미래 & 발주없음 = 정상(SQL에서 제외). 매퍼는 방어적으로 unreceived 금지
      const row = mapDelayRow({
        ...dbRow,
        POQty: 0,
        POReqQty: 0,
        ReqOverdueDays: 0,
        RequestDate: '20261028',
      });
      expect(row.category).not.toBe('unreceived');
    });

    it('입고 충족 & 불출 < 소요 → unissued (미불출) — 기준일=공정 계획시작일(구매예정일 무관)', () => {
      const row = mapDelayRow({ ...dbRow, DelvInQty: 4, OutQty: 1 });
      expect(row.category).toBe('unissued');
      expect(row.shortQty).toBe(0);
      expect(row.shortOutQty).toBe(3); // 4 - 1
    });

    it('불출 초과 기록은 shortOutQty 0으로 하한 처리한다', () => {
      const row = mapDelayRow({ ...dbRow, DelvInQty: 4, OutQty: 9 });
      expect(row.category).toBe('unissued');
      expect(row.shortOutQty).toBe(0);
    });

    it('반올림 잔여(입고·불출부족 모두 0) 행은 dust로 판정한다', () => {
      // SQL은 원시 소수(0.9999 < 1)로 통과시켰지만 반올림 후 부족 0
      const dust = mapDelayRow({ ...dbRow, DelvInQty: 4, OutQty: 3.9999 });
      expect(isRoundingDustRow(dust)).toBe(true);
      const real = mapDelayRow({ ...dbRow, DelvInQty: 4, OutQty: 1 });
      expect(isRoundingDustRow(real)).toBe(false);
    });
  });
});
