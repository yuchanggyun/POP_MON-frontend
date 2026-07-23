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

function parsePositiveInt(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v !== 'number' && typeof v !== 'string') return null;
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function requireWorkOrderKeys(keys) {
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
