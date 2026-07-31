// SP_WHITELIST 자동 감사 가드 — 화이트리스트에 등재된 SP 가 실테이블에 쓰지 않는지 전수 검사한다.
//
// 실행: node lib/__smoke__/spWhitelist.guard.mjs        (frontend/ 에서)
//       node lib/__smoke__/spWhitelist.guard.mjs --json  (CI/집계용)
//
// ★ 왜 이 가드가 필요한가 (2026-07-29)
//   웹 앱 DB 계정이 `evdm_ro`(읽기전용) → **`evdm`(sysadmin)** 으로 바뀌었다.
//   그 전까지는 `GRANT EXECUTE` 를 DB 가 거부해 주는 것이 방어선이었으나 **이제 없다.**
//   ⇒ `SP_WHITELIST` 에 SP 를 한 줄 추가하는 것이 곧 **운영 DB 쓰기 권한 부여**와 같다.
//   정본: docs/DB-EXECUTE-GRANT-CONTRACT.md
//
// ★ 이 프로젝트가 실제로 찾아낸 함정 — 이름으로는 절대 가릴 수 없다
//   `EVDM_SPDSpecOrderInfoItemQuery`        → DELETE+INSERT Evdm_TPDSpecOrderInfoItem   (4화면 공유)
//   `EVDM_SPDSpecOrderInfoOptionItemQuery`  → DELETE+INSERT Evdm_TPDSpecOptionItem
//   `EVDM_SPDSpecOrderInfoItemAnalyzeQuery` → DELETE+INSERT Evdm_TPDSpecOrderInfoItemAnalyze
//   `evdm_SPLMBOM_GroupStructure_SubQry`    → UPDATE EVDM_TPGroupStructurePLMBOM_IF
//   전부 이름이 `…Query`/`…Qry` 다. **본문 감사만이 근거다.**
//
// 검사 방법 (Python 감사기와 동일 규약)
//   ① 주석 제거  `/* */` → `--`          ← 이걸 빼면 주석 안의 INSERT 를 실쓰기로 오탐한다(실제로 겪음)
//   ② 1단 이름 판정                       `#`/`@` 로 시작하면 임시
//   ③ 2단 별칭 역추적 (R8-a)              `UPDATE P … FROM <실테이블> P` 형태를 잡는다
//   ④ 중첩 EXEC 재귀                      호출되는 SP 도 같은 검사를 받는다
//
// 판정
//   FAIL  실테이블 DML 이 하나라도 있으면 (종료코드 1)
//   WARN  동적 SQL(sp_executesql) 사용 — 정적으로 대상을 확정할 수 없다. 사람이 봐야 한다
import { getPool } from '../db.mjs';
import { SP_WHITELIST, DEV_ONLY_SP_WHITELIST } from '../ksXml.mjs';

const JSON_OUT = process.argv.includes('--json');
const MAX_DEPTH = 4;

/** ① 주석 제거 — 블록 먼저, 그다음 줄 주석 */
function stripComments(sql) {
  return sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ');
}

const isTemp = (t) => t.replace(/^\[/, '').startsWith('#') || t.replace(/^\[/, '').startsWith('@');

/** ②③ DML 대상 판정 + 별칭 역추적 */
function realTableDml(body) {
  const hits = [];
  const re = /\b(UPDATE|DELETE\s+FROM|INSERT\s+INTO|MERGE\s+INTO)\s+([#@\w.[\]]+)/gi;
  let m;
  while ((m = re.exec(body)) !== null) {
    const op = m[1].toUpperCase().split(/\s+/)[0];
    const target = m[2];
    if (isTemp(target)) continue;
    // 2단: 이 문장 이후 구간의 FROM/JOIN 에서 별칭 바인딩을 찾는다
    const seg = body.slice(m.index, m.index + 1500);
    const bind = [...seg.matchAll(/(?:FROM|JOIN)\s+([#@\w.[\]]+)\s+(?:AS\s+)?(\w+)\b/gi)]
      .filter((b) => b[2].toLowerCase() === target.toLowerCase())
      .map((b) => b[1]);
    const resolved = bind.length ? bind[0] : null;
    if (resolved === null) {
      hits.push({ op, table: target, how: '직접지정' });      // 별칭이 아니라 실제 이름
    } else if (!isTemp(resolved)) {
      hits.push({ op, table: resolved, how: `별칭 ${target}` });
    }
    // resolved 가 임시테이블이면 안전 — 기록하지 않는다
  }
  // 중복 제거
  const seen = new Set();
  return hits.filter((h) => {
    const k = `${h.op}|${h.table}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function nestedExecs(body) {
  const skip = new Set(['sp_xml_preparedocument', 'sp_xml_removedocument', 'sp_executesql']);
  return [...new Set(
    [...body.matchAll(/\bEXEC(?:UTE)?\s+([\w.[\]]+)/gi)]
      .map((m) => m[1].replace(/[[\]]/g, '').replace(/^dbo\./i, ''))
      .filter((n) => !skip.has(n.toLowerCase())),
  )];
}

const usesDynamicSql = (body) => /\bsp_executesql\b/i.test(body);

/**
 * 동적 SQL 을 쓰지만 **감사 완료된 표준 헬퍼** — 경고에서 제외한다.
 *
 * ⚠ 왜 분리하는가: 34종이 전부 같은 헬퍼 때문에 경고로 뜨면 **아무도 안 읽는다.**
 *   그 상태에서 진짜 위험한 신규 동적 SQL 이 들어오면 34개 사이에 묻힌다.
 *   "경고가 많으면 경고가 없는 것과 같다."
 *
 * 감사 근거(2026-07-29, 운영 본문 · 주석 제거 후):
 *   `_SCOMProgressTracking`   진행추적 조회 — 실테이블 DML 0건(임시테이블만)
 *   `_SCOMSourceTracking`     연결키 추적  — 〃
 *   `_SCAOpenXmlToTemp(XML)`  봉투 → #임시테이블 적재. 대상이 항상 `#` 다
 *   `_SCOMProgStatus` `_SCOMProgGetRemainder` 진행 상태·잔량 계산 — 조회
 * ⛔ `_SCOMLog` 는 **의도적으로 넣지 않았다** — `INSERT INTO <표>Log` 를 동적으로 만든다.
 *    이 헬퍼가 잡히면 그 SP 는 쓰기 SP 이므로 경고가 떠야 한다.
 */
const KNOWN_DYNAMIC = new Set([
  '_scomprogresstracking', '_scomsourcetracking',
  '_scaopenxmltotemp', '_scaopenxmltotempxml',
  '_scomprogstatus', '_scomproggetremainder',
]);

/**
 * 표준 헬퍼는 아니지만 **본문을 열어 대상을 확인한** 개별 SP.
 * 여기 넣을 때는 반드시 `대상 테이블 + 확인 일자`를 남긴다. 근거 없이 추가하면 이 가드가 무력해진다.
 */
const AUDITED_DYNAMIC = new Map([
  // 동적 SQL 이 만드는 문장은 `INSERT INTO #TempResult …` — 대상이 임시테이블이다.
  // 진행추적 컬럼명을 메타(`ProgMasterTableName` 등)에서 읽어 SELECT 절을 조립하는 구조.
  // 확인: 2026-07-29 · 운영 본문 29,649자(주석 제거 27,210) · 실테이블 DML 0건
  ['evdm_sslinvoiceiteminfoquery', 'INSERT INTO #TempResult (임시) — 2026-07-29 확인'],
]);

const pool = await getPool();
const bodyCache = new Map();

async function loadBody(sp) {
  const key = sp.toLowerCase();
  if (bodyCache.has(key)) return bodyCache.get(key);
  const r = await pool.request().query(
    `SELECT OBJECT_DEFINITION(OBJECT_ID('dbo.${sp.replace(/'/g, "''")}')) AS d`,
  );
  const raw = r.recordset?.[0]?.d ?? null;
  const v = raw === null ? null : stripComments(raw);
  bodyCache.set(key, v);
  return v;
}

/** ④ 재귀 감사 — 등재 SP 1건에 대해 중첩 전개까지 본다 */
async function auditTree(rootSp) {
  const writes = [];
  const dynamic = [];
  const missing = [];
  const visited = new Set();
  const stack = [{ sp: rootSp, depth: 0 }];
  while (stack.length) {
    const { sp, depth } = stack.shift();
    const key = sp.toLowerCase();
    if (visited.has(key) || depth > MAX_DEPTH) continue;
    visited.add(key);
    const body = await loadBody(sp);
    if (body === null) { missing.push(sp); continue; }
    for (const h of realTableDml(body)) writes.push({ ...h, via: sp });
    if (usesDynamicSql(body) && !KNOWN_DYNAMIC.has(key) && !AUDITED_DYNAMIC.has(key)) dynamic.push(sp);
    for (const n of nestedExecs(body)) {
      if (!visited.has(n.toLowerCase())) stack.push({ sp: n, depth: depth + 1 });
    }
  }
  return { writes, dynamic, missing, expanded: visited.size };
}

const names = Object.keys(SP_WHITELIST);
const results = [];
for (const sp of names) {
  results.push({ sp, ...(await auditTree(sp)) });
}

// ── 개발 전용 목록 — 실패시키지 않되 **무엇이 열렸는지 반드시 드러낸다** ──────────
//
// DEV_ONLY 는 "실테이블에 쓰는 조회 SP" 를 개발 DB(.71)에서만 허용하는 창구다.
// 쓰기가 있는 것이 정상이므로 exit 1 로 만들지 않는다. 그러나 **보이지 않으면 위험하다** —
// 리뷰어가 "개발에서 무엇이 열려 있는지" 를 이 출력으로 확인할 수 있어야 한다.
//
// 🔴 단 하나는 실패로 만든다: **같은 SP 가 양쪽 목록에 동시에 있는 것.**
//   assertWhitelisted 는 공용을 우선하므로 조용히 운영에도 열린다(개발 전용인 줄 알고 등재했는데
//   실제로는 운영에서도 도는 상태). 승격은 명시적이어야 하고, 흔적이 남아야 한다.
const devNames = Object.keys(DEV_ONLY_SP_WHITELIST);
const devResults = [];
for (const sp of devNames) {
  devResults.push({ sp, ...(await auditTree(sp)) });
}
const bothLists = devNames.filter((n) => Object.prototype.hasOwnProperty.call(SP_WHITELIST, n));

await pool.close();

const failed = results.filter((r) => r.writes.length > 0);
const notFound = results.filter((r) => r.missing.includes(r.sp));
const warned = results.filter((r) => r.writes.length === 0 && r.dynamic.length > 0);

if (JSON_OUT) {
  console.log(JSON.stringify({ total: names.length, failed, warned, notFound }, null, 2));
} else {
  console.log(`SP_WHITELIST 감사 — 등재 ${names.length}종 (중첩 재귀 포함)`);
  console.log(`DB: ${process.env.DB_HOST}:${process.env.DB_PORT} / ${process.env.DB_NAME}`);
  console.log('');
  if (failed.length) {
    console.log('🔴 실테이블 쓰기 — 화이트리스트에서 제거하거나 총괄 승인 근거를 남겨야 한다');
    for (const r of failed) {
      console.log(`   ${r.sp}`);
      for (const w of r.writes) {
        console.log(`      ${w.op.padEnd(7)} ${w.table}   (${w.how})${w.via !== r.sp ? `  ← 중첩 ${w.via}` : ''}`);
      }
    }
    console.log('');
  }
  if (notFound.length) {
    console.log('🔴 운영 DB 에 존재하지 않는 SP (오타·미배포)');
    for (const r of notFound) console.log(`   ${r.sp}`);
    console.log('');
  }
  if (warned.length) {
    console.log(`⚠ **미감사** 동적 SQL — 정적으로 대상 확정 불가, 사람이 확인할 것 (${warned.length}종)`);
    console.log('   (감사 완료된 표준 헬퍼 _SCOMProgressTracking·_SCAOpenXmlToTemp 계열은 제외돼 있다)');
    for (const r of warned) console.log(`   ${r.sp}  ← ${r.dynamic.join(', ')}`);
    console.log('');
  }
  const ok = names.length - failed.length - notFound.length;
  console.log('─'.repeat(64));
  console.log(`READ-ONLY 확인 ${ok} / 🔴 실쓰기 ${failed.length} / 🔴 미존재 ${notFound.length} / ⚠ 동적SQL ${warned.length}`);

  // ── 개발 전용 목록 공시 ────────────────────────────────────────────────────
  console.log('');
  if (!devNames.length) {
    console.log('DEV_ONLY_SP_WHITELIST — 없음 (개발 DB 에서만 열리는 SP 0종)');
  } else {
    console.log(`DEV_ONLY_SP_WHITELIST — ${devNames.length}종 (개발 DB .71 에서만 열린다)`);
    console.log('  ⚠ 아래는 **실테이블에 쓴다.** 운영(:3000)에서는 assertWhitelisted 가 거부한다.');
    for (const r of devResults) {
      console.log(`   ${r.sp}`);
      if (!r.writes.length) {
        console.log('      (쓰기 미검출 — 그렇다면 DEV_ONLY 가 아니라 SP_WHITELIST 로 옮길 후보다)');
      }
      for (const w of r.writes) {
        console.log(`      ${w.op.padEnd(7)} ${w.table}   (${w.how})${w.via !== r.sp ? `  ← 중첩 ${w.via}` : ''}`);
      }
    }
  }
  if (bothLists.length) {
    console.log('');
    console.log('🔴 **양쪽 목록에 동시에 있는 SP** — 공용이 우선하므로 조용히 운영에도 열린다');
    for (const n of bothLists) console.log(`   ${n}`);
  }
}

process.exit(failed.length + notFound.length + bothLists.length ? 1 : 0);
