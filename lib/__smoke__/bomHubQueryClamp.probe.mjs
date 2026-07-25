/**
 * frontend/lib/__smoke__/bomHubQueryClamp.probe.mjs
 * 실행: cd frontend && node lib/__smoke__/bomHubQueryClamp.probe.mjs
 *
 * Task 0.2 — 클램프(AT) 주조회 SP `EVDM_SPDGroupStructureClampPbomQuery` 안전전략 감사 probe.
 * 산출/근거 원장: docs/superpowers/specs/_discovery/2026-07-26-bomhub-query-sp.md (클램프 섹션)
 *
 * 확정 결론: strategy='web-copy' — 조회 과정에서 실테이블(evdm_TPDSpecBomOrderBuyReq) INSERT/UPDATE +
 *   _SCOMEnv→_TCOMEnvUseLog 로그를, 웹 제어 불가한 데이터/상태 조건(@PuCheck 마스터플래그·@BomChk 상태)으로
 *   실행하므로 원본 직접 화이트리스트 불가.
 *
 * ★★ 안전 정책: 이 probe는 정적 감사만 한다. 원본 SP를 EXEC하면 특정 실 사양에 대해
 *    실제 구매요청 행이 생성/수정된다(운영 데이터 변조). 따라서 0.1과 달리 라이브 delta-0 EXEC을
 *    의도적으로 수행하지 않는다. (verify-then-execute · 데이터무결성 원칙)
 *
 * 2 스텝(읽기 전용):
 *   ① 전이폐포 DML+SELECT..INTO 실테이블 스캔 (0.1 하드닝 방법론 재사용) → 실 write 존재 확인.
 *   ② 실 write 게이팅 분석 — INSERT/UPDATE 위치·감싸는 조건·별칭(PBOM) 해석·@PuCheck 원천·@WorkingTag 미사용.
 */
import { getPool } from '../db.mjs';

const ROOT_SP = 'EVDM_SPDGroupStructureClampPbomQuery';
const SYS_PROCS = new Set([
  'sp_executesql', 'sp_xml_preparedocument', 'sp_xml_removedocument', 'openxml',
]);

const pool = await getPool();

async function body(sp) {
  const r = await pool.request().input('sp', sp).query(
    'SELECT definition FROM sys.sql_modules WHERE object_id = OBJECT_ID(@sp)',
  );
  return r.recordset.length ? r.recordset[0].definition : null;
}

function isTempTarget(t) {
  return t.replace(/^\[/, '').startsWith('#') || t.startsWith('@');
}

/** 실테이블 write verb 추출 — 짧은 별칭 UPDATE는 FROM/JOIN으로 실테이블 해석(0.1 로직). */
function realWrites(def) {
  const out = {};
  for (const verb of ['INSERT', 'UPDATE', 'DELETE', 'MERGE', 'TRUNCATE']) {
    const rx = new RegExp(
      `\\b${verb}\\b\\s+(?:INTO\\s+|FROM\\s+|TABLE\\s+)?([\\[\\]\\w\\.@#]+)`, 'gi');
    const tgs = new Set();
    let m;
    while ((m = rx.exec(def)) !== null) {
      const t = m[1];
      if (isTempTarget(t)) continue;
      const bare = t.replace(/[[\]]/g, '');
      if (verb === 'UPDATE' && bare.length <= 2) {
        const seg = def.slice(m.index, m.index + 2000);
        const am = seg.match(
          new RegExp(`(?:FROM|JOIN)\\s+([\\[\\]\\w\\.#]+)\\s+(?:AS\\s+)?${bare}\\b`, 'i'));
        const resolved = am ? am[1] : 'UNRESOLVED';
        if (!isTempTarget(resolved)) tgs.add(`${bare}=>${resolved}`);
      } else if (bare.length > 2) {
        tgs.add(t);
      }
    }
    if (tgs.size) out[verb] = [...tgs].sort();
  }
  return out;
}

function selectIntoRealTargets(def) {
  const rx = /\bSELECT\b[\s\S]{0,400}?\bINTO\b\s+([^\s,(]+)/gi;
  const real = new Set();
  let m;
  while ((m = rx.exec(def)) !== null) if (!isTempTarget(m[1])) real.add(m[1]);
  return [...real].sort();
}

function execCalls(def) {
  const rx = /\bEXEC(?:UTE)?\s+([\[\]\w\.]+)/gi;
  const s = new Set();
  let m;
  while ((m = rx.exec(def)) !== null) if (!SYS_PROCS.has(m[1].toLowerCase())) s.add(m[1]);
  return [...s];
}

// ── ① 전이폐포 DML + SELECT..INTO 스캔 ──
console.log('=== ① 전이폐포 DML + SELECT..INTO 실테이블 스캔 ===');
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
  const si = selectIntoRealTargets(def);
  const parts = [];
  if (Object.keys(w).length) parts.push(`verb=${JSON.stringify(w)}`);
  if (si.length) parts.push(`SELECT-INTO-REAL=${JSON.stringify(si)}`);
  if (parts.length) anyRealWrite = true;
  console.log(`  ${sp}: ${parts.length ? parts.join(' ') : 'clean (temp #만)'}`);
  for (const e of execCalls(def)) if (!seen.has(e)) stack.push(e);
}
console.log('  전이폐포:', [...seen].sort().join(', '));
console.log(`  → 실테이블 write ${anyRealWrite ? '발견 → 직접 화이트리스트 불가' : '0'}`);

// ── ② 실 write 게이팅 분석 ──
console.log('\n=== ② 실 write 게이팅 분석 ===');
const def = await body(ROOT_SP);
// @WorkingTag / @QryType 게이트
const wtBranch = /IF[^\n]*@WorkingTag/i.test(def);
console.log('  @WorkingTag 저장분기:', wtBranch ? '있음' : '없음(선언만) → write 차단 파라미터 부재');
const qt = def.match(/@QryType\s*=\s*'[^']*'[^\n]*/i);
console.log('  @QryType:', qt ? qt[0].trim().slice(0, 70) : '(없음)', '→ 재고모드 하드코딩(생성 게이트 아님)');
// @PuCheck 원천 (실테이블?)
const pc = def.match(/@PuCheck\s*=\s*CASE[\s\S]{0,400}?FROM\s+([\[\]\w\.#]+)/i);
console.log('  @PuCheck 원천:', pc ? pc[1] : '(파싱 실패)',
  '→ 실 마스터테이블 데이터 구동(웹 제어 불가)');
// INSERT/UPDATE 위치 + 감싸는 조건
const insPos = [...def.matchAll(/INSERT\s+INTO\s+evdm_TPDSpecBomOrderBuyReq/gi)].map((m) => m.index);
console.log('  INSERT INTO evdm_TPDSpecBomOrderBuyReq 위치:', insPos);
const upd = def.match(/UPDATE\s+PBOM[\s\S]{0,4000}?JOIN\s+([\[\]\w\.#]+)\s+AS\s+PBOM\b/i);
console.log('  UPDATE PBOM 별칭 해석:', upd ? `PBOM => ${upd[1]}` : '(파싱 실패)');
const anchors = [...def.matchAll(/--\s*IF\s*위치\s*:[^\n]{0,40}/g)].map((m) => m[0].trim());
console.log('  블록 앵커:', anchors);
console.log('  _SCOMEnv(→_TCOMEnvUseLog) 호출:', /EXEC\s+dbo\._SCOMEnv/i.test(def) ? '있음(사실상 무조건)' : '없음');

console.log('\n=== 판정: strategy = web-copy ===');
console.log('  근거: 조회모드에서도 실테이블 write(데이터/상태 구동, 웹 제어불가) → 원본 직접 화이트리스트 불가.');
console.log('  ★ 라이브 delta-0 EXEC 미수행(원본 EXEC = 운영 구매요청 행 생성). Phase 2에서 _WEB 작성 후 검증.');
await pool.close();
process.exit(0);
