// frontend/lib/matOut.mjs
// 자재관리 > 자재출고 — 조회 3화면 웹 전환 데이터 레이어 (READ-ONLY).
//
// 원본(제뉴인) ↔ 웹 매핑
//   5369 자재출고요청조회          → _SPDMMOutReqListQuery      (svc 4594 m1, DataBlock1)
//   1037 자재출고요청품목조회(생산) → _SPDMMOutReqItemListQuery  (svc 3027 m1, DataBlock1)
//   1039 자재출고조회(자재별)      → _SPDMMOutProcItemListQuery (svc 3083 m1, DataBlock1)
//
// 안전 규율
//   - SP는 lib/ksXml.mjs SP_WHITELIST 등록분만 EXEC (재귀 DML-0 감사 통과분).
//   - 조회조건은 아래 FIELD_SPEC 화이트리스트를 통과한 키만 봉투에 실린다(임의 필드 주입 차단).
//   - 날짜는 NCHAR(8) 'YYYYMMDD' 고정. 빈 값이면 SP가 전기간으로 확장되므로 필수로 강제한다.
import { execQuerySp } from './ksXml.mjs';

/** 한 번에 반환할 최대 행수 — 초과분은 잘라내고 truncated=true로 알린다. */
export const MAX_ROWS = 3000;

const YMD = /^\d{8}$/;

/** 조회조건 화이트리스트. type: 'ymd' | 'int' | 'text' */
export const FIELD_SPEC = {
  reqList: {
    sp: '_SPDMMOutReqListQuery',
    dateFrom: 'ReqDate',
    dateTo: 'ReqDateTo',
    fields: {
      ReqDate: 'ymd', ReqDateTo: 'ymd', OutReqNo: 'text', DeptSeq: 'int', EmpSeq: 'int',
      CustSeq: 'int', ProgStatus: 'int', UseType: 'int', FactUnit: 'int',
      WorkDateTo: 'ymd', ProdPlanNo: 'text', WorkOrderNo: 'text', ProdReqNo: 'text',
    },
  },
  reqItemList: {
    sp: '_SPDMMOutReqItemListQuery',
    dateFrom: 'ReqDate',
    dateTo: 'ReqDateTo',
    fields: {
      ReqDate: 'ymd', ReqDateTo: 'ymd', OutReqNo: 'text', DeptSeq: 'int', EmpSeq: 'int',
      WorkOrderNo: 'text', ProcName: 'text', WorkDate: 'ymd', WorkDateTo: 'ymd',
      ItemName: 'text', ItemNo: 'text', UseType: 'int', IsReturn: 'text', FactUnit: 'int',
      PJTName: 'text', PJTNo: 'text', PJTTypeSeq: 'int', InWHSeq: 'int', OutWHSeq: 'int',
      ProdPlanNo: 'text', WorkCenterSeq: 'int', WorkCenterName: 'text', MatOutType: 'int',
    },
  },
  procItemList: {
    sp: '_SPDMMOutProcItemListQuery',
    dateFrom: 'MatOutDate',
    dateTo: 'MatOutDateTo',
    fields: {
      MatOutDate: 'ymd', MatOutDateTo: 'ymd', FactUnit: 'int', MatOutNo: 'text',
      EmpSeq: 'int', EmpName: 'text', ItemName: 'text', ItemNo: 'text', PJTName: 'text',
      WorkOrderNo: 'text', UseType: 'int', OutWHSeq: 'int', InWHSeq: 'int',
      MatOutType: 'int', ProdPlanNo: 'text', OutReqNo: 'text', AssetSeq: 'int',
      WorkCenterSeq: 'int', ItemLotNo: 'text',
    },
  },
};

/**
 * 표시 컬럼 정의 — 원본 화면 그리드 성격에 맞춘 노출 순서/한글 라벨.
 * num=우측정렬 수량·금액, ymd=YYYYMMDD 날짜 표시 변환 대상.
 */
export const COLUMNS = {
  reqList: [
    { key: 'ProgStatusName', label: '진행상태' },
    { key: 'FactUnitName', label: '생산사업장' },
    { key: 'ReqDate', label: '요청일', ymd: true },
    { key: 'OutReqNo', label: '요청번호' },
    { key: 'DeptName', label: '요청부서' },
    { key: 'EmpName', label: '요청자' },
    { key: 'CustName', label: '외주거래처' },
    { key: 'UseTypeName', label: '출고구분' },
    { key: 'WorkOrderNo', label: '작업지시번호' },
    { key: 'AssyItemNo', label: '모품목번호' },
    { key: 'AssyItemName', label: '모품목명' },
    { key: 'AssyItemSpec', label: '모품목규격' },
    { key: 'ProcName', label: '공정' },
    { key: 'AssyQty', label: '지시수량', num: true },
    { key: 'AssyProgQty', label: '진행수량', num: true },
    { key: 'ItemNo', label: '자재번호' },
    { key: 'ItemName', label: '자재명' },
    { key: 'ItemSpec', label: '자재규격' },
    { key: 'UnitName', label: '단위' },
    { key: 'Qty', label: '요청수량', num: true },
    { key: 'ProgQty', label: '출고수량', num: true },
    { key: 'ProdPlanNo', label: '생산계획번호' },
    { key: 'ProdReqNo', label: '생산의뢰번호' },
    { key: 'Remark', label: '비고' },
  ],
  reqItemList: [
    { key: 'FactUnitName', label: '생산사업장' },
    { key: 'ReqDate', label: '요청일', ymd: true },
    { key: 'OutReqNo', label: '요청번호' },
    { key: 'DeptName', label: '요청부서' },
    { key: 'EmpName', label: '요청자' },
    { key: 'UseTypeName', label: '출고구분' },
    { key: 'MatOutTypeName', label: '출고유형' },
    { key: 'WorkOrderNo', label: '작업지시번호' },
    { key: 'WorkDate', label: '작업일', ymd: true },
    { key: 'AssyItemNo', label: '모품목번호' },
    { key: 'AssyItemName', label: '모품목명' },
    { key: 'ProcName', label: '공정' },
    { key: 'WorkCenterName', label: '워크센터' },
    { key: 'OrderQty', label: '지시수량', num: true },
    { key: 'ItemNo', label: '자재번호' },
    { key: 'ItemName', label: '자재명' },
    { key: 'Spec', label: '규격' },
    { key: 'UnitName', label: '단위' },
    { key: 'Qty', label: '요청수량', num: true },
    { key: 'ProgQty', label: '출고수량', num: true },
    { key: 'LeftQty', label: '미출고수량', num: true },
    { key: 'StockQty', label: '재고수량', num: true },
    { key: 'OutWHName', label: '출고창고' },
    { key: 'InWHName', label: '입고창고' },
    { key: 'PJTNo', label: '프로젝트번호' },
    { key: 'PJTName', label: '프로젝트' },
    { key: 'ProdPlanNo', label: '생산계획번호' },
    { key: 'CustName', label: '거래처' },
    { key: 'Remark', label: '비고' },
  ],
  procItemList: [
    { key: 'FactUnitName', label: '생산사업장' },
    { key: 'MatOutDate', label: '출고일', ymd: true },
    { key: 'MatOutNo', label: '출고번호' },
    { key: 'EmpName', label: '출고자' },
    { key: 'OutWHName', label: '출고창고' },
    { key: 'InWHName', label: '입고창고' },
    { key: 'WorkOrderNo', label: '작업지시번호' },
    { key: 'AssyItemNo', label: '모품목번호' },
    { key: 'AssyItemName', label: '모품목명' },
    { key: 'ProcName', label: '공정' },
    { key: 'WorkCenterName', label: '워크센터' },
    { key: 'OrderQty', label: '지시수량', num: true },
    { key: 'ItemNo', label: '자재번호' },
    { key: 'ItemName', label: '자재명' },
    { key: 'Spec', label: '규격' },
    { key: 'UnitName', label: '단위' },
    { key: 'MatReqQty', label: '요청수량', num: true },
    { key: 'ItemQty', label: '출고수량', num: true },
    { key: 'RemainQty', label: '잔량', num: true },
    { key: 'Price', label: '단가', num: true },
    { key: 'Amt', label: '금액', num: true },
    { key: 'ItemLotNo', label: 'LotNo' },
    { key: 'OutReqNo', label: '출고요청번호' },
    { key: 'AssetName', label: '품목자산분류' },
    { key: 'PJTNo', label: '프로젝트번호' },
    { key: 'PJTName', label: '프로젝트' },
    { key: 'ProdPlanNo', label: '생산계획번호' },
    { key: 'MatRemark', label: '비고' },
  ],
};

/** nchar 고정폭 컬럼의 꼬리 공백을 제거한다(원본 SP가 NCHAR로 패딩해 내보내는 값 대응). */
export function trimValue(v) {
  return typeof v === 'string' ? v.replace(/\s+$/, '') : v;
}

/**
 * 조회조건을 화이트리스트로 정규화해 봉투 필드를 만든다.
 * @throws {Error} 날짜 형식 위반 / 필수 기간 누락
 */
export function buildFields(kind, query = {}) {
  const spec = FIELD_SPEC[kind];
  if (!spec) throw new Error(`unknown kind: ${kind}`);

  const from = String(query[spec.dateFrom] ?? '').trim();
  const to = String(query[spec.dateTo] ?? '').trim();
  if (!YMD.test(from) || !YMD.test(to)) {
    throw new Error(`${spec.dateFrom}/${spec.dateTo}는 YYYYMMDD 8자리 필수`);
  }
  if (from > to) throw new Error('시작일이 종료일보다 늦습니다');

  const out = {};
  for (const [key, type] of Object.entries(spec.fields)) {
    const raw = query[key];
    if (raw === undefined || raw === null || String(raw).trim() === '') continue;
    const v = String(raw).trim();
    if (type === 'ymd') {
      if (!YMD.test(v)) throw new Error(`${key}는 YYYYMMDD 8자리여야 합니다`);
      out[key] = v;
    } else if (type === 'int') {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 0) throw new Error(`${key}는 0 이상 정수여야 합니다`);
      if (n === 0) continue; // 0 = 전체 (SP 기본 분기와 동일)
      out[key] = String(n);
    } else {
      out[key] = v.slice(0, 200);
    }
  }
  return out;
}

/** SP 결과행을 표시 컬럼만 남기고 정규화한다. */
export function projectRows(kind, rows) {
  const cols = COLUMNS[kind];
  return rows.map((r) => {
    const o = {};
    for (const c of cols) o[c.key] = trimValue(r[c.key] ?? null);
    return o;
  });
}

/** 수량/금액 컬럼 합계 — 화면 하단 합계행용. */
export function sumColumns(kind, rows) {
  const totals = {};
  for (const c of COLUMNS[kind]) {
    if (!c.num) continue;
    totals[c.key] = rows.reduce((a, r) => a + (Number(r[c.key]) || 0), 0);
  }
  return totals;
}

/**
 * 조회 실행. 원본 화면과 동일 봉투로 SP를 EXEC 한다.
 * @returns {Promise<{columns: object[], rows: object[], totals: object, rowCount: number, truncated: boolean}>}
 */
export async function queryMatOut(pool, kind, query = {}) {
  const spec = FIELD_SPEC[kind];
  if (!spec) throw new Error(`unknown kind: ${kind}`);
  const fields = buildFields(kind, query);
  const raw = await execQuerySp(pool, spec.sp, fields);
  const truncated = raw.length > MAX_ROWS;
  const rows = projectRows(kind, truncated ? raw.slice(0, MAX_ROWS) : raw);
  return {
    columns: COLUMNS[kind],
    rows,
    totals: sumColumns(kind, rows),
    rowCount: rows.length,
    truncated,
  };
}
