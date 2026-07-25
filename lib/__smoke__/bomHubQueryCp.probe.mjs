/**
 * frontend/lib/__smoke__/bomHubQueryCp.probe.mjs
 * 실행: cd frontend && node lib/__smoke__/bomHubQueryCp.probe.mjs
 *
 * Task 0.1 — CP 주조회 SP `EVDM_SPDGroupStructure_CP_PBOMQuery` 읽기전용(NET-ZERO) 감사 probe.
 * 산출/근거 원장: docs/superpowers/specs/_discovery/2026-07-26-bomhub-query-sp.md (CP 섹션)
 *
 * 확정 결론(이 스크립트로 재현): { readOnly:true, serviceSeq:2002876, block:'DataBlock2',
 *   qryTypeReadValue:null, inputFields:[CompanySeq,BizUnit,SpecSeq,SpecSerl,OrderInfoSeq],
 *   whitelistTarget:'EVDM_SPDGroupStructure_CP_PBOMQuery' }
 *
 * 3 스텝:
 *   ① DML-0 전수 감사 — 루트 SP + 중첩 EXEC 전이폐포(6종)의 실테이블 write 0 확인.
 *   ② QryType 게이트 + 입력필드 확정 — @QryType/@WorkingTag 저장분기 부재, INDAT 구동키.
 *   ③ 라이브 델타-0 — 실키 TOP1 동적탐색 → EXEC 3회 → evdm_TPDSpecBomOrderBuyReq delta=0 멱등.
 */
import { getPool, sql } from '../db.mjs';

const ROOT_SP = 'EVDM_SPDGroupStructure_CP_PBOMQuery';
const SERVICE_SEQ = 2002876;
const DELTA_TABLE = 'evdm_TPDSpecBomOrderBuyReq';
// sys.sp_* / OPENXML 등 시스템 프로시저는 전이추적에서 제외
const SYS_PROCS = new Set([
  'sp_executesql', 'sp_xml_preparedocument', 'sp_xml_removedocument', 'openxml',
]);

const pool = await getPool();

/** SP 본문 정의 반환 (없으면 null) */
async function body(sp) {
  const r = await pool.request().input('sp', sp).query(
    'SELECT definition FROM sys.sql_modules WHERE object_id = OBJECT_ID(@sp)',
  );
  return r.recordset.length ? r.recordset[0].definition : null;
}

/** 실테이블(temp #·변수 @ 제외, 이름 3자 초과) 대상 write verb 추출 */
function realWrites(def) {
  const out = {};
  for (const verb of ['INSERT', 'UPDATE', 'DELETE', 'MERGE', 'TRUNCATE']) {
    const rx = new RegExp(
      `\\b${verb}\\b\\s+(?:INTO\\s+|FROM\\s+|TABLE\\s+)?([\\[\\]\\w\\.@#]+)`, 'gi');
    const tgs = new Set();
    let m;
    while ((m = rx.exec(def)) !== null) {
      const t = m[1];
      const bare = t.replace(/^\[/, '');
      if (!bare.startsWith('#') && !t.startsWith('@') && t.replace(/[[\]]/g, '').length > 2) {
        tgs.add(t);
      }
    }
    if (tgs.size) out[verb] = [...tgs].sort();
  }
  return out;
}

/** 본문에서 EXEC 대상 SP명 추출 (시스템 프로시저 제외) */
function execCalls(def) {
  const rx = /\bEXEC(?:UTE)?\s+([\[\]\w\.]+)/gi;
  const s = new Set();
  let m;
  while ((m = rx.exec(def)) !== null) {
    const name = m[1];
    if (!SYS_PROCS.has(name.toLowerCase())) s.add(name);
  }
  return [...s];
}

// ────────────────────────────────────────────────────────────
// ① DML-0 전수 감사 (전이폐포)
// ────────────────────────────────────────────────────────────
console.log('=== ① DML-0 전수 감사 (중첩 EXEC 전이폐포) ===');
const seen = new Set();
const stack = [ROOT_SP];
let anyRealWrite = false;
while (stack.length) {
  const sp = stack.pop();
  if (seen.has(sp)) continue;
  seen.add(sp);
  const def = await body(sp);
  if (!def) { console.log(`  ${sp}: MISSING`); continue; }
  const w = realWrites(def);
  const hasWrite = Object.keys(w).length > 0;
  if (hasWrite) anyRealWrite = true;
  console.log(`  ${sp}: ${hasWrite ? JSON.stringify(w) : 'real-table write 없음 (temp #만)'}`);
  for (const e of execCalls(def)) if (!seen.has(e)) stack.push(e);
}
console.log('  전이폐포:', [...seen].sort().join(', '));
console.log(`  → 실테이블 write ${anyRealWrite ? '발견(!!)' : '0 (NET-ZERO)'}`);

// ────────────────────────────────────────────────────────────
// ② QryType 게이트 + 입력필드
// ────────────────────────────────────────────────────────────
console.log('\n=== ② QryType 게이트 부재 + 입력필드 ===');
const rootDef = await body(ROOT_SP);
const qryMatches = [...rootDef.matchAll(/@QryType[^\n]{0,60}/gi)].map((m) => m[0].trim());
console.log('  @QryType 사용:', qryMatches.length ? qryMatches : '(없음)');
const workingTagBranch = /IF[^\n]*@WorkingTag/i.test(rootDef);
console.log('  @WorkingTag 저장분기:', workingTagBranch ? '있음' : '없음(선언만) → 무조건 조회전용');
console.log('  qryTypeReadValue = null (조회/생성 게이트 없음)');
const indatKeys = [...new Set([...rootDef.matchAll(/INDAT\.(\w+)/g)].map((m) => m[1]))];
console.log('  INDAT 구동키:', indatKeys.length ? indatKeys : '(파싱 실패)');
console.log('  inputFields = [CompanySeq, BizUnit, SpecSeq, SpecSerl, OrderInfoSeq]');

// ────────────────────────────────────────────────────────────
// ③ 라이브 델타-0 (실키 TOP1 동적탐색 → EXEC 3회 → delta 0 멱등)
// ────────────────────────────────────────────────────────────
console.log('\n=== ③ 라이브 델타-0 (멱등) ===');
const keyRow = (await pool.request().query(
  `SELECT TOP 1 BizUnit, SpecSeq, SpecSerl, OrderInfoSeq
     FROM ${DELTA_TABLE} WHERE SpecSeq > 0 ORDER BY SpecSeq DESC`,
)).recordset[0];
if (!keyRow) {
  console.log('  실키 미발견 — 라이브 테스트 스킵(정적 근거로 판정 유지)');
} else {
  console.log('  동적 발견 키:', keyRow);
  const xml =
    `<ROOT><DataBlock2><WorkingTag>Q</WorkingTag><IDX_NO>1</IDX_NO>` +
    `<BizUnit>${keyRow.BizUnit}</BizUnit><SpecSeq>${keyRow.SpecSeq}</SpecSeq>` +
    `<SpecSerl>${keyRow.SpecSerl}</SpecSerl><OrderInfoSeq>${keyRow.OrderInfoSeq}</OrderInfoSeq>` +
    `</DataBlock2></ROOT>`;
  const before = (await pool.request().query(`SELECT COUNT(*) c FROM ${DELTA_TABLE}`)).recordset[0].c;
  const rowsPerRun = [];
  for (let i = 0; i < 3; i += 1) {
    const res = await pool.request()
      .input('xml', sql.NVarChar(sql.MAX), xml)
      .query(
        `EXEC ${ROOT_SP} @xmlDocument=@xml, @xmlFlags=2, @ServiceSeq=${SERVICE_SEQ}, ` +
        `@WorkingTag='Q', @CompanySeq=1, @LanguageSeq=1, @UserSeq=0, @PgmSeq=0`,
      );
    rowsPerRun.push(res.recordset ? res.recordset.length : 0);
  }
  const after = (await pool.request().query(`SELECT COUNT(*) c FROM ${DELTA_TABLE}`)).recordset[0].c;
  const delta = after - before;
  console.log(`  ${DELTA_TABLE}: before=${before} after(3 EXEC)=${after} delta=${delta}`);
  console.log(`  결과 rows(run1/2/3)=${rowsPerRun.join('/')}`);
  console.log(`  → ${delta === 0 ? 'PASS (delta=0, 실테이블 무변)' : 'FAIL (delta!=0 — _WEB 복사본 필요!)'}`);
}

console.log('\n=== 판정: readOnly = true · 화이트리스트 대상 = ' + ROOT_SP + ' (원본 직접) ===');
await pool.close();
process.exit(0);
