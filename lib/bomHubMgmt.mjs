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

// ⚠ Evdm_TPDSpecD 에는 SpecGroupName 컬럼이 실재하지 않는다(sys.columns 실측:
//   CompanySeq,BizUnit,SpecSeq,SpecSerl,SpecGroupSerl,ControlNo,ManageCode,SpecDetailName,
//   SpecDetailNameK,ProcSeq,OnlyDesign — 2026-08-03 ERP-DB-MAIN/EVDM). 원본 SP
//   (EVDM_SPDSpecOrderInfoItemQuery_WEB)는 `_TDAUMinor K ON G.SpecGroupSerl = K.MinorSeq`로 조인해
//   `K.MinorName AS SpecGroupSerlName`을 낸다 — 같은 방식으로 조인해 SpecGroupName을 파생시킨다.
export async function fetchStructureLocks(pool, bizUnit, specSeq, companySeq = 1) {
  const r = await pool.request().input('cs', sql.Int, companySeq).input('bu', sql.Int, bizUnit).input('ss', sql.Int, specSeq)
    .query(`SELECT D.SpecSerl, D.SpecGroupSerl, K.MinorName AS SpecGroupName, D.ControlNo, D.ManageCode
            FROM Evdm_TPDSpecD D
            LEFT OUTER JOIN _TDAUMinor K ON D.CompanySeq = K.CompanySeq AND D.SpecGroupSerl = K.MinorSeq
            WHERE D.CompanySeq=@cs AND D.BizUnit=@bu AND D.SpecSeq=@ss`);
  return r.recordset;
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
  return mergeLock(rows, locks, ['SpecSerl'], 'fields', ['SpecGroupSerl', 'SpecGroupName', 'ControlNo', 'ManageCode']);
}

export async function queryItems(pool, params) {
  const rows = await execQuerySp(pool, 'EVDM_SPDSpecOrderInfoItemQuery_WEB', buildItemFields(params), { timeoutMs: 30000 });
  const locks = await fetchItemLocks(pool, params.orderInfoSeq);
  return mergeLock(rows, locks, ['OrderInfoSeq', 'SpecSerl'], 'lastdt');
}

export async function queryEbom(pool, params) {
  return execQuerySp(pool, 'evdm_SPDSummarizedEBOMQuery_WEB', buildEbomFields(params), { timeoutMs: 30000 });
}
