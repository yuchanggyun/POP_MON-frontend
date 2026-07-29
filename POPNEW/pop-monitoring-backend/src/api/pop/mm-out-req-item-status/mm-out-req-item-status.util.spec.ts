import {
  assertMmOutReqItemStatusSpWhitelisted,
  buildEnvelope,
  mapMmOutReqItemStatusRow,
  MM_OUT_REQ_ITEM_STATUS_PGM_SEQ,
  RawMmOutReqItemStatusRow,
  sumMmOutReqItemStatusRows,
} from './mm-out-req-item-status.util';

describe('mm-out-req-item-status.util', () => {
  describe('SP 화이트리스트 (read-only 게이트)', () => {
    it('조회 SP는 `_WEB` 사본만 통과한다', () => {
      expect(() =>
        assertMmOutReqItemStatusSpWhitelisted(
          'EVDM_SPDMMOutReqItemListQuery_NewTestWorkOrd_WEB',
        ),
      ).not.toThrow();
    });

    it('★ 원본 SP로 되돌리면 차단된다 — 원본 ORDER BY ITEMNO 는 비유일키다', () => {
      // 체인 실측으로 확정한 실호출 SP는 원본이 맞지만(이름에 Test가 있어도),
      // 웹은 정렬 결정성을 위해 사본을 쓴다. 되돌리면 여기서 잡힌다.
      expect(() =>
        assertMmOutReqItemStatusSpWhitelisted(
          'EVDM_SPDMMOutReqItemListQuery_NewTestWorkOrd',
        ),
      ).toThrow(/not whitelisted/i);
    });

    it.each([
      '_SPDMMOutReqCancel',
      'EVDM_SPDMMOutReqOutCheck',
      'EVDM_SPDMMOutReqOutCheckAll',
      'EVDM_SPDMMOutReqShortage',
      '_SCOMConfirm',
    ])('쓰기/상태변경 SP %s 는 차단한다', (sp) => {
      expect(() => assertMmOutReqItemStatusSpWhitelisted(sp)).toThrow(
        /not whitelisted/i,
      );
    });

    it('2002757용 SP로 대체하는 것도 차단한다 (결과셋 구성이 다르다)', () => {
      expect(() =>
        assertMmOutReqItemStatusSpWhitelisted('EVDM_SPDMMOutReqItemListQuery'),
      ).toThrow(/not whitelisted/i);
    });
  });

  it('원화면 PgmSeq는 2003412다', () => {
    expect(MM_OUT_REQ_ITEM_STATUS_PGM_SEQ).toBe(2003412);
  });

  describe('buildEnvelope', () => {
    it('원화면 조회조건 4개만 봉투에 담는다', () => {
      expect(
        buildEnvelope({
          ReqDate: '20260701',
          ReqDateTo: '20260731',
          WorkOrderNo: 'AT202607230001',
          FactUnit: 4,
        }),
      ).toBe(
        '<ROOT><DataBlock1><ReqDate>20260701</ReqDate><ReqDateTo>20260731</ReqDateTo>' +
          '<WorkOrderNo>AT202607230001</WorkOrderNo><FactUnit>4</FactUnit></DataBlock1></ROOT>',
      );
    });
  });

  describe('mapMmOutReqItemStatusRow', () => {
    // probe 실측 첫 행 (sp-2003412.out.txt)
    const raw = {
      WorkOrderNo: 'AT202607230001      ',
      ProdPlanNo: 'AT202607230001',
      WorkOrderSeq: 1372781,
      WorkOrderSerl: 1372782,
      AssyItemName: 'BREAKER ASSY',
      AssyItemNo: 'EXB05-NS285.XXE',
      OrderQty: '1.00000',
      ItemName: 'QUICK COUPLER(F)',
      ItemNo: 'A002-0016',
      ItemSeq: 54821,
      Qty: 2,
      ProgQty: 2,
      LeftQty: 0,
      InQty: 0,
      NotInQty: 2,
    } as unknown as RawMmOutReqItemStatusRow;

    it('NCHAR 패딩을 트림한다', () => {
      expect(mapMmOutReqItemStatusRow(raw).workOrderNo).toBe('AT202607230001');
    });

    it('문자열 decimal을 숫자로 변환한다', () => {
      expect(mapMmOutReqItemStatusRow(raw).orderQty).toBe(1);
    });

    it('15개 컬럼을 camelCase로 매핑한다', () => {
      const row = mapMmOutReqItemStatusRow(raw);
      expect(Object.keys(row)).toHaveLength(15);
      expect(row.assyItemNo).toBe('EXB05-NS285.XXE');
      expect(row.notInQty).toBe(2);
    });
  });

  describe('sumMmOutReqItemStatusRows', () => {
    it('6종 수량을 합산한다', () => {
      const rows = [
        { orderQty: 1, qty: 2, progQty: 2, leftQty: 0, inQty: 0, notInQty: 2 },
        { orderQty: 2, qty: 4, progQty: 4, leftQty: 0, inQty: 1, notInQty: 3 },
        {
          orderQty: null,
          qty: null,
          progQty: null,
          leftQty: null,
          inQty: null,
          notInQty: null,
        },
      ] as Parameters<typeof sumMmOutReqItemStatusRows>[0];
      expect(sumMmOutReqItemStatusRows(rows)).toEqual({
        orderQty: 3,
        qty: 6,
        progQty: 6,
        leftQty: 0,
        inQty: 1,
        notInQty: 5,
      });
    });
  });
});
