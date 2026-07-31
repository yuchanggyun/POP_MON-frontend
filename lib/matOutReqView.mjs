// frontend/lib/matOutReqView.mjs
// 자재출고요청입력(추가)_evdm (2002642) — **표시 정의 전용**. 클라이언트 번들에 들어간다.
//
// ⚠ 이 파일은 `db.mjs`/`ksXml.mjs` 를 **절대 import 하지 않는다.**
//   그러면 mssql → tls 가 클라이언트 번들에 딸려와 페이지가 통째로 500 이 된다(실제로 겪었다).
//   서버 전용 로직은 `matOutReqDetail.mjs` 에 둔다 — /mat-out 이 matOutView 를 분리한 것과 같은 이유다.

/**
 * 헤더 표시 항목 — `_SPDMMOutReqQuery` **결과셋 원문 기준**.
 * ⚠ 이 SP 는 `FactUnitName`·`UseTypeName` 을 **만들지 않는다**(코드만 나온다). 명칭 컬럼을 쓰면
 *   영구 공백이 된다 — 조회 6탭에서 겪은 «그리드 정의 ≠ SP 결과셋» 함정과 같은 종류다.
 */
export const HEADER_FIELDS = [
  { key: 'OutReqNo', label: '요청번호' },
  { key: 'ReqDate', label: '요청일', ymd: true },
  { key: 'FactUnit', label: '생산사업장(코드)' },
  { key: 'DeptName', label: '요청부서' },
  { key: 'EmpName', label: '요청자' },
  { key: 'UseType', label: '출고구분(코드)' },
  { key: 'IsConfirm', label: '확정', bool: true },
  { key: 'IsReturn', label: '반품', bool: true },
  { key: 'SupplyContCustName', label: '외주처' },
  { key: 'Remark', label: '비고' },
];

/** 표시 컬럼 — 원화면 그리드 성격에 맞춘 순서/라벨. num=우측정렬, ymd=날짜 변환. */
export const DETAIL_COLUMNS = {
  goods: [
    { key: 'OutReqGoodSerl', label: '순번', num: true },
    { key: 'WorkOrderNo', label: '작업지시번호' },
    { key: 'ProcName', label: '공정' },
    { key: 'AssyItemNo', label: '공정품번' },
    { key: 'AssyItemName', label: '공정품명' },
    { key: 'AssyItemSpec', label: '규격' },
    { key: 'UnitName', label: '단위' },
    { key: 'Qty', label: '수량', num: true },
    { key: 'OrderQty', label: '지시수량', num: true },
    { key: 'ProdPlanNo', label: '생산계획번호' },
    { key: 'Remark', label: '비고' },
  ],
  items: [
    { key: 'OutReqItemSerl', label: '순번', num: true },
    { key: 'ItemNo', label: '자재번호' },
    { key: 'ItemName', label: '자재명' },
    { key: 'Spec', label: '규격' },
    { key: 'UnitName', label: '단위' },
    { key: 'Qty', label: '요청수량', num: true },
    { key: 'NeedQty', label: '소요량', num: true },
    { key: 'PrevQty', label: '기출고수량', num: true },
    { key: 'WorkOrderNo', label: '작업지시번호' },
    { key: 'WorkDate', label: '작업일', ymd: true },
    { key: 'WorkCenterName', label: '워크센터' },
    { key: 'SerialNo', label: 'Serial(EVDM)' },
    { key: 'RealLotNo', label: 'LotNo' },
    { key: 'PJTNo', label: '프로젝트번호' },
    { key: 'CustName', label: '거래처' },
    { key: 'Remark', label: '비고' },
  ],
};
