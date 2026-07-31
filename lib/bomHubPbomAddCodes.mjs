// 화면5 BOMHub-생산BOM추가_EVDM (2003503) — 순수 상수·순수함수 (클라/서버 공용)
//
// ★ DB·네트워크 코드 금지 — 클라이언트 번들에 mssql 이 딸려 들어간다.
// 컬럼 정의는 운영 `_TCAPgmSheets`(PgmSeq=2003503, ControlSeq=1019) 원문에서 **생성**했다.
//   63열을 손으로 옮기면 오타가 난다. 시트 1019 와 1085 는 컬럼 정의가 완전히 같다(같은 그리드 2벌).
// 근거: docs/bomhub-basic-web/probes/screen_W6_bom_structure_5.md §4-1

export const PGM_SEQ = 2003503;

// ─── 봉투 필드 (OPENXML WITH 원문 실측) ───────────────────────────────────────

export const SPEC_FIELDS = Object.freeze(['BizUnit', 'SpecSeq']);
export const ORDERINFO_FIELDS = Object.freeze(['BizUnit', 'SpecSeq', 'InOutCheckYN', 'DVStatus']);

/** m3 `evdm_SPDPBOMALLQuery(_WEB)` — DataBlock2 10필드 */
export const PBOM_FIELDS = Object.freeze([
  'BizUnit', 'SpecSeq', 'ModelSeq', 'SerialNo', 'OrderInfoSeq',
  'POYn', 'POStatus', 'IsStop', 'POchk', 'ProdPlanSeq',
]);

/** m16 `evdm_SPDPBOMAddQuery` — DataBlock2 7필드 (행 드릴) */
export const ADD_FIELDS = Object.freeze([
  'BizUnit', 'SpecSeq', 'ModelSeq', 'SerialNo', 'OrderInfoSeq', 'BomOrderSeq', 'BomOrderSerl',
]);

/** 🔴 `POStatus` 기본값 — **0 을 쓰면 예외 없이 0행이 된다.**
 *  SP 는 `ISNULL(POStatus, 0)` 으로 0 을 만드는데 분기는 2000279001/2000279002 뿐이라
 *  0 은 어디에도 해당하지 않는다. 실측: 플래그없음 0행 → 2000279001 6,703행.
 *  ⚠ 이 화면은 컨트롤 DefaultValue 가 22개 전부 빈 문자다 — 기본값을 컨트롤에서 얻을 수 없고
 *    SP 분기에서 역산해야 한다. `_TDAUMinor`(MajorSeq=2000279) 실측값이다. */
export const PO_STATUS = Object.freeze({
  none: 2000279001,       // 선택안함 (= 전체)
  poReqPending: 2000279002, // 구매요청 미진행
  poAppPending: 2000279003, // 구매품의 미진행
});

export const PBOM_DEFAULTS = Object.freeze({
  POYn: '0', POStatus: PO_STATUS.none, IsStop: '0', POchk: '0', ProdPlanSeq: 0,
});

export const ORDERINFO_DEFAULTS = Object.freeze({ InOutCheckYN: '0', DVStatus: 0 });

/** 수주정보 표시열 (화면6·2 와 동일 SP) */
export const ORDERINFO_COLUMNS = Object.freeze([
  { field: 'ModelName', title: '제품명' },
  { field: 'SerialNo', title: '제작호기' },
  { field: 'SpecDate', title: '수주일자', type: 'ymd' },
  { field: 'SalesArea', title: '판매지역' },
  { field: 'TargetDvDate', title: '출하목표일', type: 'ymd' },
  { field: 'DvDate', title: '출하일', type: 'ymd' },
  { field: 'Qty', title: '출하대수', type: 'num' },
]);

/** 생산BOM 그리드 — 63열 (표시 38 / HID 25). 시트 1019 원문 Col 순서. */
export const PBOM_COLUMNS = Object.freeze([
  { field: 'SortKey', title: 'Sort', type: 'num' },
  { field: 'SpecDetailName', title: '관리그룹' },
  { field: 'SpecDetailNameK', title: '사양설명' },
  { field: 'PQty', title: '사양수량' },
  { field: 'BOMLevel', title: 'BOM레벨' },
  { field: 'Chknum', title: '항번' },
  { field: 'ParentPartNo', title: '모품번' },
  { field: 'MatYn', title: '원소재사용여부', type: 'flag' },
  { field: 'Qty', title: '수량', type: 'num' },
  { field: 'POYn', title: '구매여부', type: 'flag' },
  { field: 'PDYn', title: '유상사급', type: 'flag' },
  { field: 'NeedQty1', title: '소요수량', type: 'num' },
  { field: 'IsStop', title: '구매중단', type: 'flag' },
  { field: 'Sel', title: '품의점프', type: 'flag' },
  { field: 'ItemNo', title: '자재번호' },
  { field: 'PlmYN', title: '생산BOM', type: 'flag' },
  { field: 'ItemName', title: '자재명' },
  { field: 'SupplyInfo', title: '수급속성' },
  { field: 'ConsignedMatYN', title: '무상사급', type: 'flag' },
  { field: 'Spec', title: '자재규격' },
  { field: 'AttrMfgSeqName', title: '제조속성' },
  { field: 'AttrMfgSeq', title: '제조속성내부코드', hidden: true },
  { field: 'PORemark', title: '구매 비고' },
  { field: 'ApproReqQty', title: '품의진행수량', type: 'num' },
  { field: 'POQty', title: '발주진행수량', type: 'num' },
  { field: 'POReqQty', title: '요청진행수량', type: 'num' },
  { field: 'DelvQty', title: '납품진행수량', type: 'num' },
  { field: 'DelvInQty', title: '입고진행수량', type: 'num' },
  { field: 'PurPrice', title: '구매단가', type: 'num' },
  { field: 'StkQty', title: '현재고', type: 'num' },
  { field: 'PurCustName', title: '거래처' },
  { field: 'Stuff', title: '재질' },
  { field: 'ProcName', title: '공정' },
  { field: 'ParentProcName', title: '부모공정' },
  { field: 'ProdItemNo', title: '완성품번' },
  { field: 'ProcItemNo', title: '공정품번' },
  { field: 'ParentProcSeq', title: '부모공정내부코', type: 'num', hidden: true },
  { field: 'LocationNo', title: '사양품번' },
  { field: 'UnitName', title: '단위', hidden: true },
  { field: 'Price', title: '재고단가', type: 'num', hidden: true },
  { field: 'AssetName', title: '최종수정자', hidden: true },
  { field: 'Amt', title: '재고금액', type: 'num', hidden: true },
  { field: 'ItemRemark', title: '최종수정일', hidden: true },
  { field: 'MAXITEMNO', title: '자재번호최신', hidden: true },
  { field: 'AssetSeq', title: '재고자산분류코드', type: 'num', hidden: true },
  { field: 'UnitSeq', title: '단위내부코드', type: 'num', hidden: true },
  { field: 'ItemSeq', title: '자재내부코드', type: 'num', hidden: true },
  { field: 'PurAmt', title: '구매금액', type: 'num', hidden: true },
  { field: 'CurrName', title: '통화', hidden: true },
  { field: 'ChildRev', title: 'ChildRev', hidden: true },
  { field: 'ParentRev', title: 'ParentRev', hidden: true },
  { field: 'Select', title: '선택', type: 'flag', hidden: true },
  { field: 'ControlNo', title: '그룹' },
  { field: 'EBOMCheck', title: '전송', hidden: true },
  { field: 'OrderInfoSeq', title: 'OrderInfoSeq', hidden: true },
  { field: 'BizUnit', title: 'BizUnit', hidden: true },
  { field: 'SpecSeq', title: 'SpecSeq', hidden: true },
  { field: 'SpecSerl', title: 'SpecSerl', hidden: true },
  { field: 'BomOrderSeq', title: 'BomOrderSeq', hidden: true },
  { field: 'BomOrderSerl', title: 'BomOrderSerl', hidden: true },
  { field: 'ProcSeq', title: 'ProcSeq', hidden: true },
  { field: 'AddPBOM', title: '생산BOM추가', type: 'flag' },
  { field: 'ParentBomSerl', title: '상위BOMSerl', type: 'num', hidden: true },
]);

/** 원본 SP 정렬이 결정적임을 실측했다(2회 실행 전셀 0 불일치) → 웹은 재정렬하지 않는다. */
export const SORT_APPLIED_BY_APP = false;

/** 6,703행 실측 → 전송량 상한. DB 부하는 이걸로 줄지 않는다(타임아웃이 담당). */
export const ROW_CAP = 8000;
export const ROW_CAP_MAX = 20000;
export const QUERY_TIMEOUT_MS = 120_000;

export function fmtYmd(v) {
  const s = String(v ?? '').trim();
  return /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : s;
}
export function fmtNum(v) {
  if (v === null || v === undefined || v === '') return '';
  const n = Number(v);
  return Number.isFinite(n) ? n.toLocaleString() : String(v);
}
export function trimFlag(v) { return String(v ?? '').trim(); }
export function visibleColumns(cols, showKeys) { return cols.filter((c) => showKeys || !c.hidden); }
