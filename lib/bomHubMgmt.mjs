// frontend/lib/bomHubMgmt.mjs
// BOMHub 관리(2003430) 조회 도메인 — 서버 전용(mssql 의존).
// SP명·serviceSeq·block·필드는 docs/bomhub-mgmt-web/probes/query-contract.md(T1 manifest)가 정본이다.
// 원본 화면: BOMHub관리_EVDM (PgmSeq 2003430). 설계: docs/superpowers/specs/2026-08-03-bomhub-mgmt-web-design.md
//
// ⚠ 구현 계획(bhm-task-3-brief.md) Step3 예시 코드 대비 편차 1건 — buildOrderInfoFields 필드 수.
//   브리프 예시는 3필드({BizUnit,SpecSeq,DVStatus})였으나 manifest #2(EVDM_SPDSpecOrderInfoQuery_WEB
//   OPENXML WITH 실측)는 4필드(BizUnit,SpecSeq,InOutCheckYN,DVStatus)다. 브리프가 참조한 write-audit §3의
//   3필드는 실측 누락(감사 오류) — manifest 헤더가 "T2·T3은 이 manifest가 정본"이라 명시하므로 이를 따른다.
//   InOutCheckYN을 비워 보내면 SP WHERE 절 `@X='0' OR (@X='1' AND ...)` 양쪽이 거짓이 되어 조용히 0행이
//   되는 함정이 이 코드베이스에 반복 실증돼 있다(bomHubPbomCost.mjs/bomHubPbomAdd.mjs/bomHubPartBook.mjs
//   등 — 전부 InOutCheckYN 미노출 관리형 화면에서 기본값 '0'=전체표시를 쓰는 관행). 2003430도 출하완료제외
//   체크박스가 없는 관리 화면이라 같은 관행(기본 '0')을 따른다.
import { execQuerySp } from './ksXml.mjs';
import { sql } from './db.mjs';

export const MGMT_PGM_SEQ = 2003430;

/** 마스터(사양구조) 목록 — Evdm_SPDSpecMQuery_WEB, DataBlock1 {BizUnit,SpecSeq}. SpecSeq=0=전체(기존 BOMHub 관행). */
export function buildSpecFields({ bizUnit }) {
  return { BizUnit: bizUnit, SpecSeq: 0 };
}

/** SS1 수주정보 — EVDM_SPDSpecOrderInfoQuery_WEB, DataBlock2 {BizUnit,SpecSeq,InOutCheckYN,DVStatus}(manifest 4필드). */
export function buildOrderInfoFields({ bizUnit, specSeq, dvStatus = '', inOutCheckYN = '0' }) {
  return { BizUnit: bizUnit, SpecSeq: specSeq, InOutCheckYN: inOutCheckYN, DVStatus: dvStatus };
}

/** SS1 사양구조 — EVDM_SPDSpecStructureQuery(원본 재사용), DataBlock3 {BizUnit,SpecSeq}. */
export function buildStructureFields({ bizUnit, specSeq }) {
  return { BizUnit: bizUnit, SpecSeq: specSeq };
}

/**
 * SS2 공정품번 — EVDM_SPDSpecOrderInfoItemQuery_WEB, DataBlock4 7필드(manifest #4).
 * ⚠ SP의 WHERE는 `A.OrderInfoSeq = @OrderInfoSeq`(0 우회 없음) — orderInfoSeq 누락 시 항상 0행.
 */
export function buildItemFields({ bizUnit, specSeq, modelSeq = 0, serialNo = '', orderInfoSeq, prodPlanSeq = 0, prodPlanNo = '' }) {
  return {
    BizUnit: bizUnit,
    SpecSeq: specSeq,
    ModelSeq: modelSeq,
    SerialNo: serialNo,
    OrderInfoSeq: orderInfoSeq,
    ProdPlanSeq: prodPlanSeq,
    ProdPlanNo: prodPlanNo,
  };
}

/**
 * EBOM 요약(GetEbom) — evdm_SPDSummarizedEBOMQuery_WEB, DataBlock2 12필드(manifest #5).
 * ⚠ BizUnit은 NVARCHAR(50) — 숫자가 아니라 문자열로 실어야 한다. SP가 `EVDM_SPDEBOMSpread @BIZ_GROUP=@BizUnit`로
 *   전개 기준을 삼는데, 빈 BizUnit이면 Spread 내부 CASE가 ELSE로 빠져 결과가 왜곡된다(T2 equiv 실증) — 빈값 거부.
 */
export function buildEbomFields({
  itemSeq = 0, itemNo = '', itemBomRev = '', qty = 0, assetSeq = 0, isGroupItem = '0',
  bizUnit, serialNo = '', specSeq = 0, specSerl = 0, modelSeq = 0, orderInfoSeq = 0,
}) {
  if (bizUnit === undefined || bizUnit === null || String(bizUnit).trim() === '') {
    throw Object.assign(
      new Error('bizUnit 필요 — EBOM은 BizUnit을 NVARCHAR(50) 문자열로 요구하며 빈값이면 Spread CASE가 ELSE로 빠져 결과가 왜곡된다'),
      { code: 'BAD_PARAM' },
    );
  }
  return {
    ItemSeq: itemSeq,
    ItemNo: itemNo,
    ItemBomRev: itemBomRev,
    Qty: qty,
    AssetSeq: assetSeq,
    IsGroupItem: isGroupItem,
    BizUnit: String(bizUnit),
    SerialNo: serialNo,
    SpecSeq: specSeq,
    SpecSerl: specSerl,
    ModelSeq: modelSeq,
    OrderInfoSeq: orderInfoSeq,
  };
}

/**
 * SP 결과행에 낙관적 락 스냅샷(_lock)을 부착 — 순수함수. T4 대조 로직(_compareLock)과 대칭.
 * mode='lastdt': 단일 LastDateTime 비교. mode='fields': 지정 필드 스냅샷 비교(snapFields).
 */
export function mergeLock(rows, lockRows, keyFields, mode, snapFields = []) {
  const keyOf = (r) => keyFields.map((k) => String(r[k])).join('');
  const idx = new Map(lockRows.map((r) => [keyOf(r), r]));
  return rows.map((row) => {
    const hit = idx.get(keyOf(row));
    if (mode === 'lastdt') {
      const dt = hit?.LastDateTime instanceof Date ? hit.LastDateTime.toISOString() : (hit?.LastDateTime ?? null);
      return { ...row, _lock: { LastDateTime: dt } };
    }
    const snap = {};
    for (const f of snapFields) snap[f] = hit ? hit[f] : null;
    return { ...row, _lock: snap };
  });
}

// ── _lock 소스: SP 출력이 아니라 PK 직조회 — SP 출력 형태에 무의존 (파라미터화 필수) ──────────
export async function fetchOrderInfoLocks(pool, specSeq, companySeq = 1) {
  const r = await pool.request().input('cs', sql.Int, companySeq).input('ss', sql.Int, specSeq)
    .query('SELECT OrderInfoSeq, LastDateTime FROM Evdm_TPDSpecOrderInfo WHERE CompanySeq=@cs AND SpecSeq=@ss');
  return r.recordset;
}

export async function fetchItemLocks(pool, orderInfoSeq, companySeq = 1) {
  const r = await pool.request().input('cs', sql.Int, companySeq).input('oi', sql.Int, orderInfoSeq)
    .query('SELECT OrderInfoSeq, SpecSerl, LastDateTime FROM Evdm_TPDSpecOrderInfoItem WHERE CompanySeq=@cs AND OrderInfoSeq=@oi');
  return r.recordset;
}

// ⚠ 리뷰 Critical 픽스(컨트롤러 확정 계약, 2026-08-03) — _lock 스냅샷은 실컬럼만 쓴다.
//   Evdm_TPDSpecD 실컬럼(.206 실측 2026-08-03 17:59, ERP-DB-MAIN/EVDM): CompanySeq,BizUnit,SpecSeq,
//   SpecSerl,SpecGroupSerl,ControlNo,ManageCode,SpecDetailName,SpecDetailNameK,ProcSeq,OnlyDesign —
//   SpecGroupName·LastDateTime 없음. T4가 TRAN 내에서 이 테이블을 실컬럼으로 재조회해 대조하므로
//   스냅샷도 실컬럼(SpecGroupSerl,ControlNo,ManageCode,SpecDetailName)만이어야 한다 — 파생값(조인 결과인
//   SpecGroupName)을 스냅샷에 넣으면 T4 대조 시 원본 없음. SpecDetailName 을 포함해야 그 필드만 바뀐
//   동시변경(lost update)도 잡는다. 표시용 SpecGroupName(_TDAUMinor 파생)이 필요하면 조회 응답 rows
//   쪽에서 별도로 붙이되(SP 결과 자체가 이미 그리드 표시값을 낸다), _lock 에는 포함하지 않는다.
export async function fetchStructureLocks(pool, bizUnit, specSeq, companySeq = 1) {
  const r = await pool.request().input('cs', sql.Int, companySeq).input('bu', sql.Int, bizUnit).input('ss', sql.Int, specSeq)
    .query(`SELECT SpecSerl, SpecGroupSerl, ControlNo, ManageCode, SpecDetailName
            FROM Evdm_TPDSpecD
            WHERE CompanySeq=@cs AND BizUnit=@bu AND SpecSeq=@ss`);
  return r.recordset;
}

// 리뷰 C1 픽스(컨트롤러 확정 ⓐ, 2026-08-03) — T6(EVDM_SPDSpecOrderInfoItemCommentSave) 저장 대상은
// SS2 공정품번 그리드(EVDM_TPDSpecOrderInfoItem, 키 OrderInfoSeq+SpecSerl)가 아니라 EVDM_TPDBomPartInfo
// (키 BizUnit+ItemNo)다. queryItems의 fetchItemLocks/_lock은 SS2 자체 저장(T4 itemSave)용이라 comment
// 저장의 낙관적 락 소스가 될 수 없다(별개 테이블·별개 키). EVDM_TPDBomPartInfo는 LastUserSeq/LastDateTime을
// 보유(.206 실측 2026-08-03 14:47, ERP-DB-MAIN/EVDM) → _lock과 동일한 mode='lastdt' 소스로 쓸 수 있다.
// 계획 원안(docs/superpowers/plans/2026-08-03-bomhub-mgmt-web-general.md:299) 코드 참조 + 파라미터화 IN.
// N3(재리뷰 권고) — IN절을 1,000개씩 청크로 나눠 조회한다. 현행 표본은 사양당 ~82행이라 오늘은 절대
// 필요 없지만, SQL Server 파라미터 상한(2,100개, 이 쿼리는 CompanySeq/BizUnit 2개 고정 + IN당 1개라
// 이론상 최대 2,098개까지 가능)과 대형 사양 대비 방어적 가드다.
// 통제 Critical 2 픽스(2026-08-23) — DesignComment도 함께 조회한다. 원본 SP
// EVDM_SPDSpecOrderInfoItemCommentSave의 기존행 UPDATE가 LastDateTime을 갱신하지 않는 결함(READ-ONLY
// .206 OBJECT_DEFINITION 실측, bomHubMgmtWrite.mjs MGMT_CHAINS.commentSave 주석 참조)이라 lastdt 락이
// 최초 1회 이후 무력화된다 — commentSave 체인이 값(DesignComment) 자체를 대조하도록 전환했으므로 이
// 스냅샷도 값을 실어야 한다. LastDateTime은 폐기하지 않고 함께 가져온다(allowMissingRow의 "그 시점에
// 행이 있었는가" 판정용 참고 필드로 계속 쓰인다 — bomHubMgmtWrite.mjs _checkConflicts JSDoc 참조).
const PART_INFO_LOCK_CHUNK = 1000;
export async function fetchPartInfoLocks(pool, bizUnit, itemNos, companySeq = 1) {
  if (!Array.isArray(itemNos) || itemNos.length === 0) return [];
  const out = [];
  for (let i = 0; i < itemNos.length; i += PART_INFO_LOCK_CHUNK) {
    const chunk = itemNos.slice(i, i + PART_INFO_LOCK_CHUNK);
    const req = pool.request().input('cs', sql.Int, companySeq).input('bu', sql.Int, bizUnit);
    const placeholders = chunk.map((no, j) => {
      req.input(`in${j}`, sql.NVarChar(200), no);
      return `@in${j}`;
    });
    const r = await req.query(
      `SELECT ItemNo, LastDateTime, DesignComment FROM EVDM_TPDBomPartInfo
       WHERE CompanySeq=@cs AND BizUnit=@bu AND ItemNo IN (${placeholders.join(', ')})`,
    );
    out.push(...r.recordset);
  }
  return out;
}

/**
 * C1/N1 — queryItems 응답에 _commentLock을 _lock과 **별도 필드**로 부착(순수함수, mergeLock과 대칭).
 * T6 계약(N1로 단순화): bomHubMgmtWrite.mjs의 commentSave 체인이 `lock.snapshotField='_commentLock'`을
 * 스스로 읽으므로, UI는 queryItems 응답 행을 가공 없이 그대로 comment 저장 API로 보내면 된다 —
 * `_lock: row._commentLock`으로 옮겨 싣는 매핑이 더 이상 필요 없다(이전엔 라우트/클라이언트 책임이었음).
 * ItemNo가 빈값/결측인 행(placeholder 등)은 대조 불가 → `_commentLock:{LastDateTime:null}`.
 * ⚠ 이 경우도 commentSave.lock.keys=['BizUnit','ItemNo']라 ItemNo가 빈 문자열인 U/D 행은 execMgmtChain의
 * MISSING_KEY 가드(I6)가 _checkConflicts 진입 전에 먼저 걸러낸다 — 그 가드를 우회해 도달하면
 * `_compareLock`은 "스냅샷 객체가 존재하고 양쪽 LastDateTime이 null"이라 매치로 볼 수 있으므로,
 * 실질적인 충돌 차단은 이 필드 값이 아니라 I6 MISSING_KEY가 담당한다(이중 방어의 1선은 I6).
 * @param {object[]} rows - queryItems가 이미 조회한 SS2 행(각 행에 ItemNo 보유)
 * @param {object[]} locks - fetchPartInfoLocks 결과(ItemNo, LastDateTime)
 */
// 통제 Critical 2 픽스(2026-08-23) — _commentLock에 DesignComment를 함께 싣는다(이전엔 LastDateTime만).
// commentSave 체인(bomHubMgmtWrite.mjs MGMT_CHAINS.commentSave)이 mode:'fields'로 DesignComment 값
// 자체를 대조하도록 바뀌었기 때문 — 원본 SP가 기존행 UPDATE 시 LastDateTime을 갱신하지 않는 결함이 있어
// lastdt 락이 무력화된다. LastDateTime은 폐기하지 않고 그대로 둔다(_checkConflicts의 allowMissingRow가
// "그 시점에 EVDM_TPDBomPartInfo 행이 있었는가"를 판정하는 참고 신호로 계속 사용).
export function mergeCommentLock(rows, locks) {
  const idx = new Map(locks.map((r) => [String(r.ItemNo), r]));
  return rows.map((row) => {
    const itemNo = row.ItemNo;
    if (itemNo === undefined || itemNo === null || String(itemNo).trim() === '') {
      return { ...row, _commentLock: { LastDateTime: null, DesignComment: null } };
    }
    const hit = idx.get(String(itemNo));
    const dt = hit?.LastDateTime instanceof Date ? hit.LastDateTime.toISOString() : (hit?.LastDateTime ?? null);
    return { ...row, _commentLock: { LastDateTime: dt, DesignComment: hit?.DesignComment ?? null } };
  });
}

// ── 조회 함수 5종 ──────────────────────────────────────────────────────────────────────────
export async function querySpecs(pool, params = {}) {
  return execQuerySp(pool, 'Evdm_SPDSpecMQuery_WEB', buildSpecFields(params), { timeoutMs: 30000 });
}

export async function queryOrderInfo(pool, params) {
  const rows = await execQuerySp(pool, 'EVDM_SPDSpecOrderInfoQuery_WEB', buildOrderInfoFields(params), { timeoutMs: 30000 });
  const locks = await fetchOrderInfoLocks(pool, params.specSeq);
  return mergeLock(rows, locks, ['OrderInfoSeq'], 'lastdt');
}

export async function queryStructures(pool, params) {
  const rows = await execQuerySp(pool, 'EVDM_SPDSpecStructureQuery', buildStructureFields(params), { timeoutMs: 30000 });
  const locks = await fetchStructureLocks(pool, params.bizUnit, params.specSeq);
  return mergeLock(rows, locks, ['SpecSerl'], 'fields', ['SpecGroupSerl', 'ControlNo', 'ManageCode', 'SpecDetailName']);
}

export async function queryItems(pool, params) {
  const rows = await execQuerySp(pool, 'EVDM_SPDSpecOrderInfoItemQuery_WEB', buildItemFields(params), { timeoutMs: 30000 });
  const locks = await fetchItemLocks(pool, params.orderInfoSeq);
  const withLock = mergeLock(rows, locks, ['OrderInfoSeq', 'SpecSerl'], 'lastdt');
  // C1 — comment 저장(T6) 낙관적 락은 별개 테이블(EVDM_TPDBomPartInfo, 키 BizUnit+ItemNo)이라
  // _lock과 분리된 _commentLock으로 부착한다(mergeCommentLock 주석 참조).
  const itemNos = [...new Set(
    withLock.map((r) => r.ItemNo).filter((v) => v !== undefined && v !== null && String(v).trim() !== ''),
  )];
  const partLocks = await fetchPartInfoLocks(pool, params.bizUnit, itemNos);
  return mergeCommentLock(withLock, partLocks);
}

export async function queryEbom(pool, params) {
  return execQuerySp(pool, 'evdm_SPDSummarizedEBOMQuery_WEB', buildEbomFields(params), { timeoutMs: 30000 });
}
