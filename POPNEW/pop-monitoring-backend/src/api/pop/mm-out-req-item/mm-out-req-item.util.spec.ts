import {
  assertMmOutReqItemSpWhitelisted,
  buildEnvelope,
  checkDateRange,
  isMmOutReqItemVolatileColumn,
  mapMmOutReqItemRow,
  mmOutReqItemEquivDigest,
  MM_OUT_REQ_ITEM_FACT_UNIT_MSG,
  MM_OUT_REQ_ITEM_FACT_UNIT_REQUIRED,
  MM_OUT_REQ_ITEM_PGM_SEQ,
  MM_OUT_REQ_ITEM_VOLATILE_COLUMNS,
  parseYmd,
  RawMmOutReqItemRow,
  sumMmOutReqItemRows,
} from './mm-out-req-item.util';

describe('mm-out-req-item.util', () => {
  describe('SP 화이트리스트 (read-only 게이트)', () => {
    it('조회 SP는 `_WEB` 사본만 통과한다', () => {
      expect(() =>
        assertMmOutReqItemSpWhitelisted('EVDM_SPDMMOutReqItemListQuery_WEB'),
      ).not.toThrow();
    });

    it('★ 원본 SP로 되돌리면 차단된다 — 원본은 ORDER BY가 없어 페이징이 깨진다', () => {
      // 사본 도입(2026-07-28 사장 결재분) 이후 원본 직접 호출은 계약 위반이다.
      // 누군가 "원래 이름이 맞지 않나" 하고 되돌리면 여기서 빨간불이 난다.
      expect(() =>
        assertMmOutReqItemSpWhitelisted('EVDM_SPDMMOutReqItemListQuery'),
      ).toThrow(/not whitelisted/i);
    });

    it.each([
      'EVDM_SPDMMOutReqOutCheck',
      'EVDM_SPDMMOutReqOutCheckAll',
      '_SCOMConfirm',
      '_SPDMMOutReqCancel',
      'evdm_SPDMMOutRepItemStopRemarkSave',
    ])('쓰기/상태변경 SP %s 는 차단한다', (spName) => {
      expect(() => assertMmOutReqItemSpWhitelisted(spName)).toThrow(
        /not whitelisted/i,
      );
    });

    it('동명이형 SP(_New/_test)는 차단한다', () => {
      expect(() =>
        assertMmOutReqItemSpWhitelisted('EVDM_SPDMMOutReqItemListQuery_New'),
      ).toThrow(/not whitelisted/i);
    });
  });

  describe('PgmSeq 고정', () => {
    it('원화면 PgmSeq는 2002757이다 (SP 내부 5536/5538 분기 회피)', () => {
      expect(MM_OUT_REQ_ITEM_PGM_SEQ).toBe(2002757);
    });
  });

  describe('생산사업장 필수 (원화면 DefaultValue=CNST_FACTUNIT 대응)', () => {
    it('필수 플래그가 켜져 있다 — 전체 조회는 24,029행/104초로 타임아웃 확정', () => {
      expect(MM_OUT_REQ_ITEM_FACT_UNIT_REQUIRED).toBe(true);
    });

    it('안내 메시지는 한국어이고 사유를 담는다', () => {
      expect(MM_OUT_REQ_ITEM_FACT_UNIT_MSG).toContain('생산사업장');
    });
  });

  describe('buildEnvelope', () => {
    it('K-System 표준 봉투 구조로 감싼다', () => {
      expect(buildEnvelope({ ReqDate: '20260701', FactUnit: 4 })).toBe(
        '<ROOT><DataBlock1><ReqDate>20260701</ReqDate><FactUnit>4</FactUnit></DataBlock1></ROOT>',
      );
    });

    it('XML 특수문자를 이스케이프한다', () => {
      expect(buildEnvelope({ ItemName: 'A&B<C>' })).toContain(
        '<ItemName>A&amp;B&lt;C&gt;</ItemName>',
      );
    });
  });

  describe('parseYmd', () => {
    it.each(['20260701', '20260228', '20240229'])(
      '유효 일자 %s 를 파싱한다',
      (v) => {
        expect(parseYmd(v)).not.toBeNull();
      },
    );

    it('존재하지 않는 날짜(2026-02-29, 평년)는 null', () => {
      expect(parseYmd('20260229')).toBeNull();
    });

    it.each(['2026070', '20261301', '20260732', '', undefined, null])(
      '불량 입력 %s 는 null',
      (v) => {
        expect(parseYmd(v as string)).toBeNull();
      },
    );
  });

  describe('checkDateRange — 기간 게이트 (설계 §9 A4)', () => {
    it('31일 이내는 통과', () => {
      const r = checkDateRange('20260701', '20260731');
      expect(r.ok).toBe(true);
      expect(r.days).toBe(31);
    });

    it('상한(1년)을 넘으면 거부하고 한국어 메시지를 준다', () => {
      // 2026-07-29: 사업장별 상한표 폐지. 남은 상한은 입력 위생용 1년이고,
      // 실제 비용 판정은 사전 COUNT(L·W)가 한다.
      const r = checkDateRange('20250101', '20260701');
      expect(r.ok).toBe(false);
      expect(r.message).toContain('최대 366일');
    });

    it('32일은 이제 통과한다 (개정 후 실측 근거)', () => {
      // 옛 31일 상한은 개정 전 SP 성능에서 나온 값이다.
      expect(checkDateRange('20260701', '20260801').ok).toBe(true);
    });

    it('시작일이 종료일보다 늦으면 거부', () => {
      const r = checkDateRange('20260731', '20260701');
      expect(r.ok).toBe(false);
      expect(r.message).toContain('시작일이 종료일보다');
    });

    it('기간 미입력은 거부 (무제한 조회 방지)', () => {
      const r = checkDateRange(undefined, undefined);
      expect(r.ok).toBe(false);
      expect(r.message).toContain('YYYYMMDD');
    });

    it('같은 날은 1일로 계산', () => {
      expect(checkDateRange('20260701', '20260701').days).toBe(1);
    });
  });

  describe('mapMmOutReqItemRow', () => {
    // probe 실측 행(sp-2002757-real.out.txt 첫 행)에서 발췌
    const raw = {
      IDX_NO: 101,
      IsStop: '0',
      ReqDate: '20260701',
      OutReqNo: '202607010009',
      DeptName: '유압생산팀',
      EmpName: '유창열',
      WorkOrderNo: 'AT202607010083      ',
      ItemName: 'HOSE',
      ItemNo: 'H001-0017D153',
      ItemSeq: 85141,
      Qty: '1.00000',
      ProgQty: 0,
      LeftQty: 1,
      StockQty: 12,
      Price: 6240,
      Amt: 6240,
      ProgStatus: '작성',
      FactUnit: 4,
      ProductDate: '',
    } as unknown as RawMmOutReqItemRow;

    it('NCHAR 패딩을 트림한다', () => {
      expect(mapMmOutReqItemRow(raw).workOrderNo).toBe('AT202607010083');
    });

    it('문자열로 온 decimal을 숫자로 변환한다', () => {
      expect(mapMmOutReqItemRow(raw).qty).toBe(1);
    });

    it("날짜는 'YYYYMMDD' 문자열 그대로 유지한다 (UTC 밀림 방지)", () => {
      expect(mapMmOutReqItemRow(raw).reqDate).toBe('20260701');
    });

    it('camelCase 키로 매핑한다', () => {
      const row = mapMmOutReqItemRow(raw);
      expect(row.outReqNo).toBe('202607010009');
      expect(row.deptName).toBe('유압생산팀');
      expect(row.progStatus).toBe('작성');
    });

    it('누락 컬럼은 null이 된다', () => {
      expect(mapMmOutReqItemRow(raw).bomRemark).toBeNull();
    });
  });

  describe('sumMmOutReqItemRows', () => {
    it('수량·금액을 합산한다', () => {
      const rows = [
        { qty: 1, progQty: 0, leftQty: 1, amt: 6240 },
        { qty: 2, progQty: 2, leftQty: 0, amt: 34350 },
        { qty: null, progQty: null, leftQty: null, amt: null },
      ] as Parameters<typeof sumMmOutReqItemRows>[0];
      expect(sumMmOutReqItemRows(rows)).toEqual({
        qty: 3,
        progQty: 2,
        leftQty: 1,
        amt: 40590,
      });
    });

    it('빈 배열은 0 합계', () => {
      expect(sumMmOutReqItemRows([])).toEqual({
        qty: 0,
        progQty: 0,
        leftQty: 0,
        amt: 0,
      });
    });
  });

  /* ================================================================== */
  /* ★ 동등성 다이제스트 — 휘발 열(IDX_NO) 제외 (R19 §3 P2)                */
  /* ================================================================== */
  //
  // 배경: 안 B(`OPTION(RECOMPILE)`) 적용본과 R06 배포본을 대조했더니 3케이스에서
  //   전체 행 해시가 어긋났다. 열 단위로 파보니 **73열 중 IDX_NO 1열**만 달랐고
  //   (2,452행 중 2,451행 불일치), 나머지 72열은 값·순서가 완전히 같았다.
  //   IDX_NO는 SP가 임시테이블 적재 중 매기는 순번이라 실행계획이 바뀌면 값이 바뀐다.
  //   → 해시에 넣어두면 계획이 흔들릴 때마다 거짓 「결과 불일치」가 뜨고,
  //     진짜 차이가 그 소음에 묻힌다.
  //
  // 이 규칙을 문서가 아니라 **코드로** 고정한다. 도구(py 스크립트)에만 적어 두면
  // 다음 사람이 새 도구를 짜면서 그대로 재발시킨다.
  describe('mmOutReqItemEquivDigest (동등성 판정)', () => {
    const base = [
      { OutReqNo: '202607010009', ItemSeq: 85141, Qty: 1, IDX_NO: 0 },
      { OutReqNo: '202607010010', ItemSeq: 85142, Qty: 2, IDX_NO: 1 },
    ];

    it('★ IDX_NO만 다르면 동등하다 — 실행계획 변화로 인한 거짓 불일치 차단', () => {
      // planB 실측 재현: 행0의 IDX_NO 가 0 → 26 으로 통째로 밀렸다
      const planB = base.map((r, i) => ({ ...r, IDX_NO: 26 + i }));
      expect(mmOutReqItemEquivDigest(planB)).toBe(
        mmOutReqItemEquivDigest(base),
      );
    });

    it('★ 업무 열이 하나라도 바뀌면 다르다 — 제외가 과잉이 아님을 실증(변이 주입)', () => {
      // 제외 목록이 너무 넓으면 "항상 같다"가 되어 게이트가 무의미해진다.
      const mutated = base.map((r, i) =>
        i === 0 ? { ...r, Qty: 1.00001 } : r,
      );
      expect(mmOutReqItemEquivDigest(mutated)).not.toBe(
        mmOutReqItemEquivDigest(base),
      );
    });

    it('행 순서가 바뀌면 다르다 — S-10에서 순서는 SQL이 정하는 계약이다', () => {
      expect(mmOutReqItemEquivDigest([...base].reverse())).not.toBe(
        mmOutReqItemEquivDigest(base),
      );
    });

    it('열 순서에는 둔감하다 — 열 순서는 계약이 아니다', () => {
      const reordered = base.map((r) => ({
        IDX_NO: r.IDX_NO,
        Qty: r.Qty,
        ItemSeq: r.ItemSeq,
        OutReqNo: r.OutReqNo,
      }));
      expect(mmOutReqItemEquivDigest(reordered)).toBe(
        mmOutReqItemEquivDigest(base),
      );
    });

    it('null과 문자열 "null"을 구분한다 (타입 태그 직렬화)', () => {
      expect(mmOutReqItemEquivDigest([{ A: null }])).not.toBe(
        mmOutReqItemEquivDigest([{ A: 'null' }]),
      );
      expect(mmOutReqItemEquivDigest([{ A: 1 }])).not.toBe(
        mmOutReqItemEquivDigest([{ A: '1' }]),
      );
    });

    it('행 경계가 뭉개지지 않는다 (구분자 유실 회귀)', () => {
      expect(mmOutReqItemEquivDigest([{ A: 'x' }, { A: 'y' }])).not.toBe(
        mmOutReqItemEquivDigest([{ A: 'xy' }]),
      );
    });

    it('빈 결과셋은 고정 다이제스트를 준다', () => {
      expect(mmOutReqItemEquivDigest([])).toBe(mmOutReqItemEquivDigest([]));
    });

    describe('isMmOutReqItemVolatileColumn — 표기 무관', () => {
      it.each(['IDX_NO', 'idxNo', 'idx_no', 'IDXNO'])(
        '%s 는 휘발 열이다 (Raw/웹 표기 양쪽)',
        (col) => {
          expect(isMmOutReqItemVolatileColumn(col)).toBe(true);
        },
      );

      it.each(['Qty', 'qty', 'OutReqSeq', 'ItemSeq'])(
        '%s 는 휘발 열이 아니다',
        (col) => {
          expect(isMmOutReqItemVolatileColumn(col)).toBe(false);
        },
      );

      it('제외 목록은 IDX_NO 하나뿐이다 — 늘어나면 근거를 함께 적어야 한다', () => {
        expect([...MM_OUT_REQ_ITEM_VOLATILE_COLUMNS]).toEqual(['IDX_NO']);
      });
    });
  });
});
