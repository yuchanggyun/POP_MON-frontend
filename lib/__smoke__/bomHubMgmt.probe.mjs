// frontend/lib/__smoke__/bomHubMgmt.probe.mjs
// 실행: cd frontend && node lib/__smoke__/bomHubMgmt.probe.mjs
// BOMHub 관리(2003430) 조회 계약 실측 — READ-ONLY (SELECT/OBJECT_DEFINITION만)
import { getPool, sql } from '../db.mjs';
import { SP_WHITELIST, DEV_ONLY_SP_WHITELIST } from '../ksXml.mjs';

const TARGETS = [
  'Evdm_SPDSpecMQuery',            // 마스터
  'EVDM_SPDSpecOrderInfoQuery',    // SS1 수주정보
  'EVDM_SPDSpecStructureQuery',    // SS1 사양구조
  'EVDM_SPDSpecOrderInfoItemQuery',// SS2 (쓰기 확정 — _WEB 필요)
  'evdm_SPDSummarizedEBOMQuery',   // GetEbom
];

const pool = await getPool();
try {
  // 1) 기존 _WEB 사본 존재 여부(.206) + 화이트리스트 등재 여부(SP_WHITELIST/DEV_ONLY 양쪽)
  for (const spName of TARGETS) {
    const web = spName + '_WEB';
    const r = await pool.request().input('a', sql.NVarChar(400), spName).input('b', sql.NVarChar(400), web)
      .query(`SELECT name, object_id, modify_date FROM sys.objects WHERE name IN (@a,@b) AND type='P'`);
    console.log(spName, '=> .206:', r.recordset.map(x => `${x.name}(${x.object_id}, ${x.modify_date?.toISOString?.().slice(0,10)})`).join(' | ') || 'NONE');
    console.log('   SP_WHITELIST 원본:', SP_WHITELIST[spName] ? JSON.stringify(SP_WHITELIST[spName]) : '-',
      '| _WEB:', SP_WHITELIST[web] ? JSON.stringify(SP_WHITELIST[web]) : '-');
    console.log('   DEV_ONLY_SP_WHITELIST 원본:', DEV_ONLY_SP_WHITELIST[spName] ? JSON.stringify(DEV_ONLY_SP_WHITELIST[spName]) : '-',
      '| _WEB:', DEV_ONLY_SP_WHITELIST[web] ? JSON.stringify(DEV_ONLY_SP_WHITELIST[web]) : '-');
  }
  // 2) 원본 SP 본문에서 OPENXML WITH 필드 목록 추출 (조회 SP는 자체 OPENXML — 감사 §3)
  //    + @PgmSeq 분기 존재 여부(기존 화이트리스트 재사용 시 pgmSeq 충돌 위험 판정용, 이번 probe 보강)
  for (const spName of TARGETS) {
    const r = await pool.request().input('n', sql.NVarChar(400), spName)
      .query(`SELECT OBJECT_DEFINITION(OBJECT_ID(@n)) AS body`);
    const body = r.recordset[0]?.body || '';
    const m = body.match(/OPENXML[\s\S]{0,200}?N?'(\/ROOT\/DataBlock\d+)'[\s\S]*?WITH\s*\(([\s\S]*?)\)/i);
    console.log(`\n== ${spName} == block=${m?.[1] ?? '?'}`);
    console.log((m?.[2] ?? 'WITH 미발견').replace(/\s+/g, ' ').slice(0, 800));
    const pgmSeqRefs = [...body.matchAll(/[^\n]*@PgmSeq[^\n]*/gi)].map(x => x[0].trim());
    console.log('   @PgmSeq 참조:', pgmSeqRefs.length, pgmSeqRefs.length ? '건 — ' + pgmSeqRefs.slice(0, 5).join(' || ') : '(참조 없음 — pgmSeq 무관)');
  }
  // 3) 출력 컬럼 LastDateTime 포함 여부: 본문 마지막 SELECT에 LastDateTime 문자열 존재로 1차 판정
  for (const spName of TARGETS) {
    const r = await pool.request().input('n', sql.NVarChar(400), spName)
      .query(`SELECT OBJECT_DEFINITION(OBJECT_ID(@n)) AS body`);
    const body = r.recordset[0]?.body || '';
    console.log(spName, 'LastDateTime in body:', /LastDateTime/i.test(body));
  }
} finally { await pool.close(); }
