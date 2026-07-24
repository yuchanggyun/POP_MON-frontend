// /scm/work-report — 외주구매실적등록(SCM) (2002609 FrmSCMSFCWorkReport_evdm) 웹 조회부.
// 계약 원장: docs/scm-web/probes/wr_contract.md (⚠ T1 실측 조정, 계획서 상단 §11-1/§11-2 우선)
//
// order-detail: evdm_SSCMSFCWorkOrderQuery(이미 등재, osp-orders 재사용)를 WorkOrderSeq/Serl 키
//   한정 봉투로 EXEC — 봉투 25필드 중 키 2필드+CustSeq(scope)만 채우고 나머지는 빈값.
//   evdm_SPDSFCWorkOrderDetailQuery(출력 1컬럼뿐, "상세" 아님, §11-1)는 미사용/미등재.
//
// materials: _SPDSFCWorkReportMatQuery는 CustSeq를 봉투/출력 어디에도 갖지 않는다(§4/§11-2).
//   따라서 표준 enforceCustScope 후행 적용이 불가능(적용하면 소유자도 0행) — 서버가 먼저
//   evdm_SSCMSFCWorkOrderQuery+enforceCustScope로 지시 소유를 확인(0행이면 MatQuery 자체를
//   호출하지 않고 빈 rows 반환 — 존재 비노출, 403 아님)한 뒤에만 MatQuery를 EXEC하고,
//   그 결과는 무필터(normalizeDupColumns만)로 반환한다.
//
// reports: _SPDSFCWorkReportQuery(기등재, prodResults.mjs와 동일 SP) — 출력 CustSeq 실귀속
//   확인됨(wr_contract.md §4 4.) → enforceCustScope 정상 적용. 노출 필터는 workOrderNo+dateFr/dateTo만.
import { execQuerySp } from '../ksXml.mjs';
import { enforceCustScope } from './scope.mjs';
import { normalizeDupColumns } from './ospOrders.mjs';

const YMD = /^\d{8}$/;
const cleanText = (v, max = 100) => (typeof v === 'string' ? v.slice(0, max) : '');
const cleanYmd = (v) => (typeof v === 'string' && YMD.test(v) ? v : '');

export class KeyValidationError extends Error {}
export class SaveValidationError extends Error {}

function parsePositiveInt(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v !== 'number' && typeof v !== 'string') return null;
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// save.js가 DB 호출 전(400, DB 미접촉) 키 형식만 먼저 검증할 때도 재사용 — export.
export function requireWorkOrderKeys(keys) {
  const k = keys ?? {};
  const workOrderSeq = parsePositiveInt(k.workOrderSeq);
  const workOrderSerl = parsePositiveInt(k.workOrderSerl);
  if (workOrderSeq === null || workOrderSerl === null) {
    throw new KeyValidationError('workOrderSeq/workOrderSerl는 양의 정수여야 합니다');
  }
  return { workOrderSeq, workOrderSerl };
}

// evdm_SSCMSFCWorkOrderQuery 봉투 — osp_orders_contract.md §2, rowpattern /ROOT/DataBlock1, 25필드.
// 키 한정 조회(리스트 필터 아님)라 키 2필드+CustSeq(scope)만 채우고 나머지 23필드는 빈값.
export function buildOrderDetailFields(keys, scope) {
  const { workOrderSeq, workOrderSerl } = requireWorkOrderKeys(keys);
  return {
    WorkOrderSeq: workOrderSeq,
    WorkOrderSerl: workOrderSerl,
    FactUnit: '',
    DeptSeq: '',
    ChainGoodsSeq: '',
    ProgStatus: '',
    WHSeq: '',
    WorkType: '',
    WorkOrderNo: '',
    ProdPlanNo: '',
    GoodItemName: '',
    GoodItemNo: '',
    GoodItemSpec: '',
    WorkCenterSeq: '',
    WorkCenterName: '',
    ProcName: '',
    WorkOrderDate: '',
    WorkOrderDateTo: '',
    WorkDate: '',
    WorkDateTo: '',
    PJTName: '',
    PJTNo: '',
    CustSeq: scope.custSeq,
    PoNo: '',
    IsCfm: '',
  };
}

// _SPDSFCWorkReportMatQuery 봉투 — wr_contract.md §2, rowpattern /ROOT/DataBlock2, 4필드.
// ⚠ 이 봉투엔 CustSeq 필드 자체가 없다(§4/§11-2) — scope는 시그니처만 유지(호출 규약 통일),
// 소유 검증은 queryMaterials()가 evdm_SSCMSFCWorkOrderQuery 선행 조회로 별도 수행한다.
// [CRITICAL FIX — wr_equiv.md §3] WorkReportSeq/FactUnit은 SP의 실질 필터(L197 등)다. 빈값이면
// OPENXML이 NULL로 파싱하고 `A.WorkReportSeq = NULL`은 3치논리상 항상 UNKNOWN → 항상 0행.
// queryMaterials()가 소유 선검증에서 이미 확보한 ownerRow(evdm_SSCMSFCWorkOrderQuery 결과 1행)의
// 동일 필드를 그대로 채운다 — 원장 §3-4 권고 수정.
export function buildMaterialFields(keys, ownerRow, _scope) {
  const { workOrderSeq, workOrderSerl } = requireWorkOrderKeys(keys);
  const row = ownerRow ?? {};
  return {
    WorkReportSeq: row.WorkReportSeq ?? '',
    FactUnit: row.FactUnit ?? '',
    WorkOrderSeq: workOrderSeq,
    WorkOrderSerl: workOrderSerl,
  };
}

// _SPDSFCWorkReportQuery 봉투 — prodResults.mjs와 동일 SP, 노출 필터만 workOrderNo+dateFr/dateTo로 축소.
export function buildReportListFields(filters, scope) {
  const f = filters ?? {};
  return {
    WorkDate: cleanYmd(f.dateFr),
    WorkDateTo: cleanYmd(f.dateTo),
    WorkOrderNo: cleanText(f.workOrderNo, 20),
    CustSeq: scope.custSeq,
  };
}

// materials 소유 선검증 분기 — 순수함수로 분리해 유닛으로 발화 증명(브리프 요구).
export function shouldQueryMaterials(ownerRows) {
  return Array.isArray(ownerRows) && ownerRows.length > 0;
}

function sessionOpts(session) {
  return {
    companySeq: Number(session.companySeq) || 1,
    userSeq: Number(session.userSeq) || 0,
  };
}

export async function queryOrderDetail(pool, session, keys, scope) {
  const fields = buildOrderDetailFields(keys, scope);
  const rows = await execQuerySp(pool, 'evdm_SSCMSFCWorkOrderQuery', fields, sessionOpts(session));
  return normalizeDupColumns(enforceCustScope(rows, scope));
}

export async function queryMaterials(pool, session, keys, scope) {
  // 소유 선검증 — 0행이면 MatQuery 자체를 호출하지 않는다(존재 비노출, wr_contract.md §11-2).
  const ownerRows = await queryOrderDetail(pool, session, keys, scope);
  if (!shouldQueryMaterials(ownerRows)) return [];
  const fields = buildMaterialFields(keys, ownerRows[0], scope);
  const rows = await execQuerySp(pool, '_SPDSFCWorkReportMatQuery', fields, sessionOpts(session));
  // ⚠ enforceCustScope 후행 적용 금지 — 이 SP는 CustSeq를 출력하지 않는다(ksXml.mjs 등재 주석과 동일 사유,
  // wr_contract.md §11-2). 적용하면 소유자 본인 조회도 0행이 된다. 소유 검증은 위 queryOrderDetail로 완료.
  return normalizeDupColumns(rows);
}

export async function queryReports(pool, session, filters, scope) {
  const fields = buildReportListFields(filters, scope);
  const rows = await execQuerySp(pool, '_SPDSFCWorkReportQuery', fields, sessionOpts(session));
  return normalizeDupColumns(enforceCustScope(rows, scope));
}

// --- buildSaveRows: 저장 봉투 빌더 (wr_save_contract.md §3, save.js가 gate-ON 시에만 호출) ---

// wr_save_contract.md §2-A ord2: `SetDataColFill(outputData,'DataBlock1','CheckServiceSeq',base.serviceSeq)`.
// base.serviceSeq는 SAVE-PRIMARY 진입점(svc2000447.MethodSeq=1) 자신의 ServiceSeq — K-WF 실행 시점에
// 엔진이 스스로 채우는 값이라 리터럴로 고정한다(ksXmlWrite.mjs WR_CHAIN_ENTRY_SERVICE_SEQ.save와 동일값,
// 그 상수는 export되지 않아 여기서는 원장 §0/§2-A 근거로 값만 재사용).
const WR_SAVE_CHECK_SERVICE_SEQ = 2000447;

const MAX_REAL_LOT_NO = 30; // wr_save_contract.md §3-2: RealLotNo NVARCHAR(30)
const MAX_REMARK = 200; // wr_save_contract.md §3-2: Remark NVARCHAR(200)
const MAX_SERIAL_NO_FROM = 40; // wr_field_sourcing.md §1-4: SerialNoFrom NVARCHAR(40)

function parseNonNegInt(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v !== 'number' && typeof v !== 'string') return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 ? n : null;
}

// WorkHour/ProcHour(decimal9) — OKQty/BadQty(정수)와 달리 소수 허용(§1-4: 8/480 동시 최빈값 —
// 단위 시/분 혼재 추정, 정수 강제 시 소수 입력 화면과 불일치할 위험).
function parseNonNegNumber(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v !== 'number' && typeof v !== 'string') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/**
 * 저장 봉투 빌더 — 2909.DataBlock1(115필드, wr_save_contract.md §3-2) 중 저장 1건에 실제로 실을
 * 필드만 골라 행 1건 배열로 만든다(save.js가 execWrWriteChain(pool,'save',rows,userSeq)에 그대로 전달).
 *
 * 서버 채움 경계(보안) — 지시 소속 키(FactUnit/DeptSeq/WorkOrderSeq/WorkOrderSerl/WorkCenterSeq/CustSeq)는
 * 반드시 save.js가 소유 검증까지 마친 ownerRow(queryOrderDetail 결과 1행)에서만 채운다. input에 동명
 * 키가 실려 있어도 이 함수는 절대 읽지 않는다 — 클라이언트가 다른 지시의 FactUnit 등을 밀어넣어
 * 교차 저장을 시도하는 경로를 원천 차단(golden-principles §6 경계 검증).
 *
 * ownerRow 실키 대조 — osp_orders_contract.md §2(evdm_SSCMSFCWorkOrderQuery **입력** 25필드 계약)와
 * 대조하면 GoodItemSeq/ProcSeq/AssyItemSeq/ProdUnitSeq/ProcRev는 없다(GoodItemName/No/Spec, ProcName만
 * 있음). 그러나 **입력 봉투와 실제 출력 컬럼은 다르다** — `docs/scm-web/probes/osp_orders_equiv.md` §2
 * (2026-07-22 실측, 웹 API 응답 첫 행 컬럼 키 82개 전량 나열)가 이 SP의 실제 EXEC 응답에 `GoodItemSeq`/
 * `ProcSeq`/`AssyItemSeq`/`ProdUnitSeq`/`ProcRev` 전부가 존재함을 증명한다. `docs/scm-web/probes/
 * wr_equiv.md` §1도 동일 SP를 미성 지시(1358555/1358556) 키로 EXEC한 표본에서 `WorkReportSeq` 등 부가
 * 출력 필드가 실제로 채워짐을 별도 확인했다(§3-2 진단). 따라서 ownerRow(=queryOrderDetail 결과 행, 이
 * SP의 실제 SELECT 출력)에서 다섯 필드를 그대로 옮긴다(T3의 "소스 없음" 판단은 입력 계약 25필드 기준의
 * 오판 — T3b 정정. AssyItemSeq/ProdUnitSeq/ProcRev는 T3b 리뷰 Important #1로 동일 패턴 추가).
 *
 * Lua 변형 재현(wr_save_contract.md §2-A, T2 인계 ①) — SAVE-PRIMARY 체인 내부 Lua 스텝을 초기 행에
 * 선반영한다: ord2 CheckServiceSeq col-fill(=2000447), ord5 IsDelete='0'/IsProductItem='1'.
 * ⚠ 이 3필드는 2909.DataBlock1의 선언된 115필드 목록엔 없다(§3-2 — K-WF가 런타임 DataTable에 동적으로
 * 얹는 컬럼이라 CrTableSql엔 안 잡힘). 본 러너(`_runChain`, ksXmlWrite.mjs)는 원 K-WF처럼 스텝마다
 * DataBlock 스키마를 갈아끼우지 않고 'previous' echo로 단일 행 구조를 그대로 넘기므로, 이 필드들이
 * 뒤 스텝까지 온전히 살아남는다는 보장은 없다 — 브리프가 지목한 범위(초기 행에 값을 싣는 것)까지만
 * 구현하고, 스텝별 완전 재현은 T2 concern #2(브리지 미배선, 후속 태스크)로 이월한다.
 * cut 전용 `SetDataColFill(...,'InOutType','130')`은 브리프가 명시적으로 범위 밖(cut 실행기 몫)이라
 * 여기 미구현 — ⚠단 원장 §2-A ord15에는 SAVE 체인에도 동일 SetDataColFill이 있다(cut 전용이 아님).
 * 브리프 스코프와 원장의 이 불일치는 구현하지 않고 보고서 concerns로만 표기한다(추측으로 채우지 않음).
 *
 * @param {object} input - 클라이언트 저장 요청 바디(save.js가 위임). 서버채움 동명 키는 전부 무시.
 * @param {object} ownerRow - queryOrderDetail(소유 검증 완료) 결과 1행.
 * @param {object} session - erp_sess 페이로드. EmpSeq는 session.empSeq에서만 채운다.
 * @param {object} _scope - 시그니처 유지(buildMaterialFields와 동일 관례) — CustSeq는 ownerRow가 이미
 *   소유검증을 거친 값이라 scope 재확인이 불필요해 미사용.
 * @returns {object[]} 행 1건 배열
 * @throws {SaveValidationError} WorkDate/OKQty/BadQty/RealLotNo/Remark 검증 실패
 */
export function buildSaveRows(input, ownerRow, session, _scope) {
  const src = input ?? {};
  const owner = ownerRow ?? {};

  const workDate = src.workDate;
  if (typeof workDate !== 'string' || !YMD.test(workDate)) {
    throw new SaveValidationError('작업일(workDate)은 YYYYMMDD 8자여야 합니다');
  }

  const okQty = parseNonNegInt(src.okQty);
  if (okQty === null) throw new SaveValidationError('양품수량(okQty)은 0 이상 정수여야 합니다');
  const badQty = parseNonNegInt(src.badQty);
  if (badQty === null) throw new SaveValidationError('불량수량(badQty)은 0 이상 정수여야 합니다');
  if (okQty === 0 && badQty === 0) {
    throw new SaveValidationError('양품수량/불량수량 중 하나는 0보다 커야 합니다');
  }

  const realLotNo = src.lotNo === null || src.lotNo === undefined ? '' : String(src.lotNo);
  if (realLotNo.length > MAX_REAL_LOT_NO) {
    throw new SaveValidationError(`LotNo는 ${MAX_REAL_LOT_NO}자 이하여야 합니다`);
  }
  const remark = src.remark === null || src.remark === undefined ? '' : String(src.remark);
  if (remark.length > MAX_REMARK) {
    throw new SaveValidationError(`비고는 ${MAX_REMARK}자 이하여야 합니다`);
  }

  const empSeq = Number(session?.empSeq) || 0;

  // Task 6(wr_field_sourcing.md §1-4 BLOCKED 해소) — WorkHour/ProcHour/SerialNoFrom은 광역 모집단에서
  // 진짜 다값(WorkHour: 8 vs 480 동시 최빈값, 단위 시/분 혼재 추정 — 안전 상수화 불가)이 확인돼
  // ownerRow/파생 유도가 불가능한 서비스 계약 필수 입력필드로 T5 리뷰가 확정했다. WorkHour/ProcHour는
  // 0 이상 숫자만 검증하고 단위 변환은 하지 않는다(원화면과 동일 단위 입력을 폼 placeholder로 안내 —
  // pages/scm/work-report/index.js).
  const workHour = parseNonNegNumber(src.workHour);
  if (workHour === null) throw new SaveValidationError('작업시간(workHour)은 0 이상 숫자여야 합니다');
  const procHour = parseNonNegNumber(src.procHour);
  if (procHour === null) throw new SaveValidationError('실작업시간(procHour)은 0 이상 숫자여야 합니다');

  // SerialNoFrom — §1-4 광역 실측 84.5%가 blank라 기본값 ''도 유효(필수 아님), 15.4%는 실제 시리얼값.
  const serialNoFrom = src.serialNoFrom === null || src.serialNoFrom === undefined ? '' : String(src.serialNoFrom);
  if (serialNoFrom.length > MAX_SERIAL_NO_FROM) {
    throw new SaveValidationError(`시작 Serial(serialNoFrom)은 ${MAX_SERIAL_NO_FROM}자 이하여야 합니다`);
  }

  return [{
    // 서버 채움 — ownerRow에서만(위 JSDoc 경계 참조). input 동명 키는 절대 읽지 않는다.
    WorkOrderSeq: owner.WorkOrderSeq ?? '',
    WorkOrderSerl: owner.WorkOrderSerl ?? '',
    FactUnit: owner.FactUnit ?? '',
    DeptSeq: owner.DeptSeq ?? '',
    WorkCenterSeq: owner.WorkCenterSeq ?? '',
    CustSeq: owner.CustSeq ?? '',
    // 출력 컬럼 실존 확인(osp_orders_equiv.md §2/wr_equiv.md §1, T3b 정정) — ownerRow에서만 채운다.
    GoodItemSeq: owner.GoodItemSeq ?? '',
    ProcSeq: owner.ProcSeq ?? '',
    // 리뷰 Important #1: AssyItemSeq/ProdUnitSeq/ProcRev도 동일 패턴 — osp_orders_equiv.md §2 실출력
    // 82컬럼에 전부 실존 확인(GoodItemSeq/ProcSeq와 같은 목록), wr_save_contract.md §3-2 2909.DataBlock1
    // 계약에도 존재(ProcRev NCHAR(2), AssyItemSeq INT, ProdUnitSeq INT) — ownerRow에서만 채운다.
    AssyItemSeq: owner.AssyItemSeq ?? '',
    ProdUnitSeq: owner.ProdUnitSeq ?? '',
    ProcRev: owner.ProcRev ?? '',
    // Task 5(wr_field_sourcing.md §1) — 2909.DataBlock1 헤더 NOT NULL 20필드 중 7필드가 ownerRow
    // 직접 소스로 확정됐다: `.206` 미성 실적(_TPDSFCWorkReport WHERE LastUserSeq=332, 22,144행) 전량을
    // (CompanySeq,WorkOrderSeq,WorkOrderSerl) 정확 조인으로 _TPDSFCWorkOrder(=ownerRow 원천 테이블)와
    // 대조한 결과 0/22144 불일치(완전 일치) — GoodItemSeq/ProcSeq와 동일 근거 등급.
    WorkStartTime: owner.WorkStartTime ?? '',
    WorkEndTime: owner.WorkEndTime ?? '',
    WorkType: owner.WorkType ?? '',
    ChainGoodsSeq: owner.ChainGoodsSeq ?? '',
    IsProcQC: owner.IsProcQC ?? '',
    IsLastProc: owner.IsLastProc ?? '',
    IsPjt: owner.IsPjt ?? '',
    // WorkCondition1-6: ownerRow 필드명은 WorkCond1-6(WorkOrder 원문 케이싱, 82컬럼 실출력) —
    // 저장 계약 필드명 WorkCondition1-6과 다르다(동일 개념, 이름만 다름 — 함정 주의). WorkOrder측
    // WorkCond1-3(nvarchar)/4-6(decimal)은 sys.columns 실측상 nullable이라 ISNULL 보호(''/0)한다
    // (WorkReport측 WorkCondition1-6은 전부 NOT NULL — 미보호 시 제약 위반).
    WorkCondition1: owner.WorkCond1 ?? '',
    WorkCondition2: owner.WorkCond2 ?? '',
    WorkCondition3: owner.WorkCond3 ?? '',
    WorkCondition4: owner.WorkCond4 ?? 0,
    WorkCondition5: owner.WorkCond5 ?? 0,
    WorkCondition6: owner.WorkCond6 ?? 0,
    EmpSeq: empSeq,
    // 클라이언트 입력(검증 통과분)
    WorkDate: workDate,
    OKQty: okQty,
    BadQty: badQty,
    ProdQty: okQty + badQty,
    // Task 5 — StdUnitOKQty/StdUnitBadQty/StdUnitProdQty: ownerRow에 동명 필드가 없다(WorkOrder측
    // StdUnitQty는 오더 전체의 표준단위 수량 상수로 완전히 다른 개념 — wr_field_sourcing.md §1 확인,
    // 이 population에서 1~350 등 다값이라 별개임이 실측 확정). `.206` 실측(22,144/22,144 완전일치)
    // 결과 WorkReport 저장값은 입력 OKQty/BadQty/ProdQty를 그대로 복제한다 — 단위환산이 아니라 파생값.
    StdUnitOKQty: okQty,
    StdUnitBadQty: badQty,
    StdUnitProdQty: okQty + badQty,
    RealLotNo: realLotNo,
    Remark: remark,
    // 서버 강제 — 클라이언트가 무엇을 보내든 무시하고 'A' 고정
    WorkingTag: 'A',
    // Lua 변형 재현(위 JSDoc 참조)
    CheckServiceSeq: WR_SAVE_CHECK_SERVICE_SEQ,
    IsDelete: '0',
    IsProductItem: '1',
    // Task 5 — WorkerQty: ownerRow에 동명 필드가 있으나(evdm_SSCMSFCWorkOrderQuery 82컬럼 출력) 그
    // 소스는 `SUM(CurrWorkerCnt) FROM _TPDBaseWorkCenterEmp WHERE CompanySeq=14`(SP 소스 실측 하드코딩)
    // 이고, `.206`엔 CompanySeq=14 행이 0건(_TPDBaseWorkCenterEmp 전체 8행, 전량 CompanySeq=6)이라
    // 이 서브쿼리는 항상 NULL을 반환하는 **사망 필드**다(동명 함정 — 이름이 같다고 그대로 옮기면 NULL이
    // 실려 NOT NULL 위반). 실측(`.206` 미성 22,144행 + 광역 최근 50,000행 전량)에서 WorkReport.WorkerQty는
    // 100% 리터럴 0 — ownerRow와 무관한 서버 상수로 채운다.
    WorkerQty: 0,
    // Task 6 — 서비스 계약 필수 입력필드(위 검증 통과분, wr_field_sourcing.md §1-4 BLOCKED 해소).
    WorkHour: workHour,
    ProcHour: procHour,
    SerialNoFrom: serialNoFrom,
  }];
}
