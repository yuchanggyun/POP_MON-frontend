// frontend/lib/ksXml.mjs
// K-System 표준 조회 SP 호출용 XML 봉투 유틸. READ-ONLY — SP_WHITELIST 외 EXEC 불가.
// 봉투 규격(2026-07-06 .206 실측): element-centric(xmlFlags=2),
//   EXEC <sp> @xmlDocument, @xmlFlags=2, @ServiceSeq, @WorkingTag='Q',
//        @CompanySeq=1, @LanguageSeq=1, @UserSeq=0, @PgmSeq=2003435
import { sql } from './db.mjs';

const PGM_SEQ = 2003435; // FrmPDGroupStructureQMergeOne_evdm (BOMHub조회-호기별)

/** 조회 전용 SP 화이트리스트 — 2026-07-06 .206 소스 전수검사(실테이블 DML 0건) 통과분만 등록 */
// 2026-07-06 웹 전용 _WEB SP로 교체 (원본 복사+튜닝, 동등성 전컬럼 검증 완료 — 원본 SP는 불변)
export const SP_WHITELIST = {
  Evdm_SPDSpecMQuery_WEB: { serviceSeq: 2002727, block: 'DataBlock1' },
  EVDM_SPDSpecOrderInfoQuery_WEB: { serviceSeq: 2002728, block: 'DataBlock2' },
  evdm_SPDPBOMALLQuery_WEB: { serviceSeq: 2002876, block: 'DataBlock2' },
};

export function assertWhitelisted(spName) {
  if (!Object.prototype.hasOwnProperty.call(SP_WHITELIST, spName)) {
    throw new Error(`SP not in whitelist (read-only guard): ${spName}`);
  }
  return SP_WHITELIST[spName];
}

export function escapeXml(v) {
  if (v === null || v === undefined) return '';
  return String(v)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

/** { BizUnit: 2, SerialNo: 'x' } → '<ROOT><DataBlock2><BizUnit>2</BizUnit>…</DataBlock2></ROOT>' */
export function buildEnvelope(blockName, fields) {
  const inner = Object.entries(fields)
    .map(([k, v]) => `<${k}>${escapeXml(v)}</${k}>`)
    .join('');
  return `<ROOT><${blockName}>${inner}</${blockName}></ROOT>`;
}

/** 화이트리스트 SP를 표준 봉투로 EXEC — recordset 배열 반환 */
// 요청 타임아웃 60s는 db.mjs 풀 config(requestTimeout)에서 보장
export async function execQuerySp(pool, spName, fields) {
  const meta = assertWhitelisted(spName);
  const xml = buildEnvelope(meta.block, fields);
  const req = pool.request();
  req.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
  req.input('xmlFlags', sql.Int, 2);
  req.input('ServiceSeq', sql.Int, meta.serviceSeq);
  req.input('WorkingTag', sql.NVarChar(10), 'Q');
  req.input('CompanySeq', sql.Int, 1);
  req.input('LanguageSeq', sql.Int, 1);
  req.input('UserSeq', sql.Int, 0);
  req.input('PgmSeq', sql.Int, PGM_SEQ);
  const result = await req.execute(spName);
  return result.recordset ?? [];
}
