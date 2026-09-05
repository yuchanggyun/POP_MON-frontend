// frontend/lib/__smoke__/cpBoomFab.rehearse.mjs
// CP 붐 제관 웹 P2 Task 6 — `.71`(ERP-DEV/EVDMDEV) 종단 리허설.
// 요구사항 정본: .superpowers/sdd/cpw2-task-6-brief.md, 팀리드 실측 브리핑(2026-09-04).
//
// ① 품목 8건(items) → ② 세트 M+D(setCreate) → ③ 호기 1건 생성(serials) → 검산
//   → 역순 원복(serialsDelete → setDelete → rollbackItems → 파이썬 std_proctype --rollback-ledger)
//   → NET-ZERO(20테이블 + 키 재조회).
//
// 실행 전 필수: 표준 유형 6종을 파이썬으로 먼저 등록해 원장을 만든다(이 스크립트는 등록하지 않는다):
//   cd ksystem_cli && python -m tools.fe_ladder_register.std_proctype --target work --rules cp --keep \
//     --wc-override "S01=64,S02=20,S03=21,S04=18,S05=66,S06=22"
// → 출력된 ledger_std_cp_work_<stamp>.jsonl 경로를 --std-ledger 로 넘긴다.
//
// 실행:
//   cd frontend && CP_BOOM_FAB_WRITE_ENABLED=true DB_HOST=172.18.100.71 DB_NAME=EVDMDEV \
//     node lib/__smoke__/cpBoomFab.rehearse.mjs --model-seq 20012407 --boom-code CP21ZX-BOOM \
//     --model-name CP21ZX --std-ledger <ksystem_cli 기준 상대경로 또는 절대경로> \
//     [--reuse-1843 <seq>] [--keep] [--via-api]
//
// DB_USER/DB_PW 는 이 스크립트가 기존 frontend/.env.local 값을 그대로 재사용한다(별도 주입 불요, 아래
// bootstrapEnv() — .206/.71 계정이 동일함을 사전 실측 확인했다. 출력하지 않는다).
//
// --keep 이면 (6)역순 원복·(7)NET-ZERO 재확인을 생략한다(P3 UI 확인용 — 잔재가 남는다, 수동 원복 필요).
//
// --via-api[P3 T3 신설] — setCreate 도 items/serials/serialsDelete/setDelete/rollbackItems 와 마찬가지로
// handleWrite('setCreate') 경유로 실행한다(가드 7단계 → assertStdMap → EXISTS → ITEMS_MISSING →
// execCpBoomChainSeq, 6 액션 전부 API 가드 종단 실증). 없으면 회차16/17 과 동일하게 execCpBoomChainSeq
// 직접 호출(구 방식, 하위호환) — 1843 치환 때문에 API 가드를 우회했던 이전 사유는 아래 1843 치환이
// stdMap 오버라이드로 승격되면서 --via-api 에서도 재현 가능해졌다.
//
// 1843 치환(★라이브러리 코드는 순수 추가만, 기존 동작 불변) — `.71` 에는 ProcTypeSeq=1843(세트 Sort6
// 재사용 표준유형)이 없다(683 은 존재). [P3 T3 Step 1] 치환을 stdMap 단계로 승격했다 — cpBoomFabWrite.
// setDRows()가 stdMap 에서 '1843' 키를 먼저 찾고, 있으면 그 값을 쓴다(없으면 종전대로 리터럴 1843).
// 이 스크립트는 setCreate 호출 시 stdMap 에 `{ 1843: reuse1843 }` 를 실어 보낸다(reuse1843 기본값:
// `.71` 최대 ProcTypeSeq, 683 제외) — cpBoomFabWrite.mjs/cpBoomFabApi.mjs 본문은 여전히 건드리지
// 않는다(브리프 지시 유지, 대신 이 스크립트가 stdMap 데이터로 넣는다).
//
// 붐 기종 마스터(_TDAUMinor MajorSeq=2001, `-BOOM` 접미)[P3 T3 신설] — `.71` 에 0건이라(T2 실측)
// handleWrite/handleModels 경유 통제가 실제 사용자 흐름을 재현하려면 이 마스터가 필요하다. 없으면
// STEP 0.5 가 1건 생성(파라미터화 INSERT)하고, --keep 이 아닌 정상 종료 경로에서 STEP 7.5 가 원복
// (DELETE)한다.
//
// [최종리뷰 I-2 반영, 리드 확정 — A-4] args.modelSeq 는 이 -BOOM 코드의 MinorSeq(=boomMaster.minorSeq)를
// 가리켜야 한다는 것이 결재서 §5.4 의 확정된 계약이며, doSetCreate(cpBoomFabApi.mjs)가 이제 그 정합을
// 서버에서 강제한다(_TDAUMinor MajorSeq=2001/MinorSeq=@modelSeq/MinorName=@boomCode/IsUse='1' 0행이면
// MODEL_MISMATCH). 회차19(--model-seq 20013818 = boomMaster.minorSeq)가 이 계약을 그대로 실증한다.
// 회차16/17은 --via-api 없이 execCpBoomChainSeq를 직접 호출해 이 가드를 타지 않았고, 회차18은 --via-api
// 였지만 완제품 MinorSeq(20012407)를 썼다 — 가드 도입 이후 회차18과 동일한 호출(--via-api + 완제품
// MinorSeq)은 더 이상 통과하지 않는다(의도된 결과, REHEARSAL 정정 항목).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_DIR = path.resolve(__dirname, '..', '..'); // lib/__smoke__ -> lib -> frontend
const REPO_ROOT = path.resolve(FRONTEND_DIR, '..');        // frontend -> ksystem_agent
const KSYSTEM_CLI_DIR = path.join(REPO_ROOT, 'ksystem_cli');

// ---------------------------------------------------------------------------
// CLI 인자
// ---------------------------------------------------------------------------
function parseArgs(argv) {
  const out = { keep: false, viaApi: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--model-seq') out.modelSeq = Number(argv[++i]);
    else if (a === '--boom-code') out.boomCode = argv[++i];
    else if (a === '--model-name') out.modelName = argv[++i];
    else if (a === '--std-ledger') out.stdLedger = argv[++i];
    else if (a === '--reuse-1843') out.reuse1843 = Number(argv[++i]);
    else if (a === '--serial') out.serial = argv[++i];
    else if (a === '--keep') out.keep = true;
    // [P3 T3] --via-api — setCreate 도 execCpBoomChainSeq 직접호출 대신 handleWrite('setCreate') 경유로
    // 실행한다(6 액션 전부 API 가드 체인 종단 실증, 팀리드 지시). 1843 치환은 stdMap 오버라이드로 승격됐으므로
    // (cpBoomFabWrite.setDRows Step 1 수정) API 경로에서도 라이브러리 코드 불변으로 재현 가능하다.
    else if (a === '--via-api') out.viaApi = true;
    else { console.error(`알 수 없는 인자: ${a}`); process.exit(2); }
  }
  if (!out.modelSeq || !out.boomCode || !out.modelName || !out.stdLedger) {
    console.error('필수 인자 누락: --model-seq --boom-code --model-name --std-ledger');
    process.exit(2);
  }
  return out;
}
const args = parseArgs(process.argv.slice(2));
// 호기 표본 — 기본값 0990(리드 지정, 브리프 예시값 9990 아님). 회차17(T7) 부터 --serial 로 재지정 가능
// (같은 조합 재사용 시 표본 혼동을 피하기 위함, 팀리드 지시 — 최소 수정).
const SERIAL = args.serial || '0990';

// ---------------------------------------------------------------------------
// env 부트스트랩 — DB_HOST/DB_NAME 은 호출자가 명령줄로 주입(브리프 계약), DB_USER/DB_PW 만
// frontend/.env.local 에서 보충한다(이미 process.env 에 있으면 건드리지 않음). 값은 절대 출력하지 않는다.
// db.mjs.loadEnvLocal()은 DB_HOST&&DB_NAME 이 이미 있으면 .env.local 을 아예 읽지 않으므로(운영 오염 방지
// 가드), 이 스크립트가 명령줄로 DB_HOST/DB_NAME만 주입하면 DB_USER/DB_PW 가 비어 접속이 실패한다 — 그
// 구멍을 여기서 메운다. DB_PORT 도 `.env.local`(14233, .206 전용)을 절대 상속하지 않고 .71 고정값(1433)을 쓴다.
// ---------------------------------------------------------------------------
function readEnvFile(p) {
  const out = {};
  let raw;
  try { raw = fs.readFileSync(p, 'utf8'); } catch { return out; }
  for (const line of raw.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#') || !t.includes('=')) continue;
    const i = t.indexOf('=');
    const k = t.slice(0, i).trim();
    let v = t.slice(i + 1);
    const h = v.indexOf('#');
    if (h >= 0) v = v.slice(0, h);
    out[k] = v.trim();
  }
  return out;
}
if (!process.env.DB_HOST || !process.env.DB_HOST.includes('172.18.100.71')) {
  console.error(`⛔ DB_HOST 가 172.18.100.71(.71) 이 아니다(현재: ${process.env.DB_HOST || '(미설정)'}) — 운영 오접속 방지, 중단`);
  process.exit(1);
}
process.env.DB_NAME = process.env.DB_NAME || 'EVDMDEV';
process.env.DB_PORT = '1433'; // .71 고정 — .env.local(.206용 14233)을 상속하지 않는다
if (!process.env.DB_USER || !process.env.DB_PW) {
  const local = readEnvFile(path.join(FRONTEND_DIR, '.env.local'));
  process.env.DB_USER = process.env.DB_USER || local.DB_USER;
  process.env.DB_PW = process.env.DB_PW || local.DB_PW || local.DB_PASSWORD;
}
process.env.CP_BOOM_FAB_WRITE_ENABLED = 'true';

const { getPool } = await import('../db.mjs');
const {
  execCpBoomChainSeq, setMRow, setDRows, assertStdMap, CP_BOOM_FAB_PGM,
} = await import('../cpBoomFabWrite.mjs');
const { boomItems, ITEMNO_PREFIX } = await import('../cpBoomRules.mjs');
const { openLedger } = await import('../cpBoomFabLedger.mjs');
const { handleWrite } = await import('../cpBoomFabApi.mjs');

// ---------------------------------------------------------------------------
// 공통 헬퍼(bomHubMgmt.rehearsal.mjs 관용 그대로)
// ---------------------------------------------------------------------------
const failures = [];
function pass(label, detail = '') { console.log(`  [PASS] ${label}${detail ? ' — ' + detail : ''}`); }
function fail(label, detail = '') { console.log(`  [FAIL] ${label}${detail ? ' — ' + detail : ''}`); failures.push(label); }
function check(label, ok, detail = '') { ok ? pass(label, detail) : fail(label, detail); return ok; }
function mustHave(arr, label) {
  if (!Array.isArray(arr) || arr.length === 0) {
    // [P3 T3 리뷰 I-2] process.exit(1) 직접 종료 대신 throw 로 바꾼다 — main() 의 최종 catch(안전망 정리
    // 경로, 아래 restoreBoomMasterSafetyNet)가 STEP 0.5 에서 생성한 붐 기종 마스터를 원복할 수 있게
    // 한다. mustHave() 호출은 전부 STEP 0.5(붐 기종 마스터 확보) 이후에만 있으므로 이 변경이 그 이전
    // 단계의 동작에 영향을 주지 않는다.
    throw new Error(`표본 없음(공허 통과 금지) — ${label} — 중단`);
  }
  return arr;
}
async function q(pool, text, params = {}) {
  const req = pool.request();
  for (const [k, v] of Object.entries(params)) req.input(k, v);
  return (await req.query(text)).recordset;
}
function inParams(prefix, arr, req) {
  return arr.map((v, i) => { req.input(`${prefix}${i}`, v); return `@${prefix}${i}`; }).join(',');
}
async function qIn(pool, prefix, arr, buildSql) {
  const req = pool.request();
  const placeholders = inParams(prefix, arr, req);
  return (await req.query(buildSql(placeholders))).recordset;
}

// ---------------------------------------------------------------------------
// API 레이어 호출 헬퍼(items/rollbackItems/serials/serialsDelete/setDelete 는 실제 handleWrite 경유 —
// 브리프 "웹 실행기·API 로직" 요구사항을 실제 가드 체인(스코프 가드 I-1/I-5, STD_MISMATCH 등)까지
// 포함해 검증한다). [P3 T3 N-5, 2026-09-05 정정] setCreate 도 --via-api 지정 시 handleWrite 경유(회차18) —
// 1843 치환이 stdMap 오버라이드로 승격되면서(위 헤더 §1843 치환 참조) API 경로에서도 재현 가능해졌다.
// --via-api 미지정 시엔 하위호환으로 execCpBoomChainSeq 를 직접 호출한다(구 방식, STEP 3 아래 분기 참조).
// ---------------------------------------------------------------------------
const USER_SEQ = 603; // 유창균/IT팀 — 다른 리허설 선례(bomHubMgmt.rehearsal.mjs)와 동일 표본, 권한 무관(deps 로 우회)
const API_DEPS = {
  sameOrigin: () => true,
  requireSession: () => ({ userSeq: USER_SEQ }),
  fetchUserPgmSecu: async () => new Map([
    [CP_BOOM_FAB_PGM.items, '1'],
    [CP_BOOM_FAB_PGM.set, '1'],
    [CP_BOOM_FAB_PGM.serials, '1'],
  ]),
};
function makeRes() {
  return {
    statusCode: null,
    body: undefined,
    setHeader() {},
    status(code) { this.statusCode = code; return this; },
    json(obj) { this.body = obj; return this; },
  };
}
async function callWrite(action, payload, dryRun = false) {
  const req = { method: 'POST', body: { action, payload, dryRun } };
  const res = makeRes();
  await handleWrite(req, res, API_DEPS);
  return { status: res.statusCode, body: res.body };
}

// ---------------------------------------------------------------------------
// 20테이블 NET-ZERO 카운트(같은 술어: CompanySeq=1 전체 COUNT) — 품목 12(File 포함) + 세트 M/D 2 +
// _TPDBOM + _TPDBOMManagement + ROU 4종.
// ---------------------------------------------------------------------------
const TABLES = [
  '_TDAItem', '_TDAItemClass', '_TDAItemSales', '_TDAItemStock', '_TDAItemProduct', '_TDAItemPurchase',
  '_TDAItemUnit', '_TDAItemUnitModule', '_TDAItemDefUnit', '_TPDBaseItemQCType', '_TDAItemRemark', '_TDAItemFile',
  'Evdm_TPDProcItemAutoSetM', 'Evdm_TPDProcItemAutoSetD',
  '_TPDBOM', '_TPDBOMManagement',
  '_TPDROUItemProcRev', '_TPDROUItemProcWC', '_TPDROUItemProcRevFactUnit', '_TPDROUItemProcMat',
];
const COUNT_SQL = TABLES.map((t) => `SELECT '${t}' AS tbl, COUNT(*) AS n FROM ${t} WHERE CompanySeq=1`).join('\nUNION ALL\n');
async function countAll(pool) {
  const rows = await q(pool, COUNT_SQL);
  const out = {};
  for (const r of rows) out[r.tbl] = Number(r.n);
  return out;
}
function diffFrom(base, cur) {
  const out = {};
  for (const k of Object.keys(base)) out[k] = cur[k] - base[k];
  return out;
}
function sameCounts(a, b) {
  const keys = Object.keys(a);
  return keys.every((k) => a[k] === b[k]) && keys.length === Object.keys(b).length;
}
let checkpointNo = 0;
async function recount(pool, base, label, expectedDeltaFromBase = null) {
  checkpointNo += 1;
  const cur = await countAll(pool);
  if (expectedDeltaFromBase === null) {
    const ok = sameCounts(base, cur);
    check(`재카운트#${checkpointNo} (${label}) == 직전기준`, ok, ok ? '' : `기준=${JSON.stringify(base)} 현재=${JSON.stringify(cur)}`);
  } else {
    const got = diffFrom(base, cur);
    const keys = Object.keys(expectedDeltaFromBase);
    const ok = keys.every((k) => got[k] === expectedDeltaFromBase[k]);
    check(`재카운트#${checkpointNo} (${label}) delta == 기대치`, ok,
      ok ? '' : `기대=${JSON.stringify(expectedDeltaFromBase)} 실측=${JSON.stringify(got)}`);
  }
  return cur;
}

// ITEM_DELTA_PER_ROW — 품목 1건이 남기는 12테이블 발자국(research §1-4/§1-5 실측 그대로,
// _TDAItemFile 은 A 경로에서 항상 0).
const ITEM_DELTA_PER_ROW = {
  _TDAItem: 1, _TDAItemClass: 1, _TDAItemSales: 1, _TDAItemStock: 1, _TDAItemProduct: 1, _TDAItemPurchase: 1,
  _TDAItemUnit: 1, _TDAItemUnitModule: 11, _TDAItemDefUnit: 11, _TPDBaseItemQCType: 1, _TDAItemRemark: 1, _TDAItemFile: 0,
};
function scaleDelta(perRow, n) {
  const out = {};
  for (const [k, v] of Object.entries(perRow)) out[k] = v * n;
  return out;
}
function addDelta(...deltas) {
  const out = {};
  for (const d of deltas) for (const [k, v] of Object.entries(d)) out[k] = (out[k] ?? 0) + v;
  return out;
}

// ---------------------------------------------------------------------------
// 파이썬 표준 원장 파서(DB 접속 없음, 순수 함수) — event=save/stage=std_proctype/table=_TPDProcType
// 행의 {temp,real,name} 을 모아 stdMap(S01~S06 → 실번호)을 만든다. register.py Ledger.record 포맷.
// ---------------------------------------------------------------------------
function loadStdLedger(ledgerPath) {
  const abs = path.isAbsolute(ledgerPath) ? ledgerPath : path.join(KSYSTEM_CLI_DIR, ledgerPath);
  const text = fs.readFileSync(abs, 'utf8');
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const stdMap = {};
  const names = {};
  let openTarget = null;
  for (const line of lines) {
    let obj;
    try { obj = JSON.parse(line); } catch { continue; }
    if (obj.event === 'open') openTarget = obj.target;
    if (obj.event === 'save' && obj.stage === 'std_proctype' && obj.table === '_TPDProcType') {
      for (const r of obj.rows) { stdMap[r.temp] = Number(r.real); names[r.temp] = r.name; }
    }
  }
  return { stdMap, names, openTarget, absPath: abs };
}

function runPython(argsArr) {
  return execFileSync('python', argsArr, { cwd: KSYSTEM_CLI_DIR, encoding: 'utf8' });
}

// ---------------------------------------------------------------------------
// [P3 T3, 리드 추가 지시 #2] 붐 기종 마스터(_TDAUMinor MajorSeq=2001, `-BOOM` 접미 코드) — `.71` 에 0건
// (T2 실측). handleWrite/handleModels 경유 통제가 실제 사용자 흐름(모델 드롭다운→코드 선택)을 재현하려면
// 이 마스터가 존재해야 한다. 없으면 1건 생성하고(파라미터화 INSERT — 표준 기초코드 SP 미확인이라 이 경로
// 선택, 근거는 STEP 0.5 로그·리포트에 남긴다), 끝에 원복(DELETE)한다. `_TDAUMinor` 는 이 화면(cp-boom-fab)의
// 쓰기 스코프 밖 테이블이므로 20테이블 전역 COUNT_SQL 에 넣지 않고, MajorSeq=2001+이번 MinorSeq 로 좁힌
// 대조(report.narrow, F-11 관용과 동형)로만 검증한다 — _TDAUMinor 전체는 자유 텍스트 4,857+건이라 전역
// COUNT 는 공유 개발DB 잡음에 취약하고(R7 원칙과 동일 이유), 좁힌 대조가 이 리허설이 만든 행 하나만
// 정확히 겨냥한다.
// ---------------------------------------------------------------------------
async function ensureBoomMaster(pool, boomCode) {
  const existing = await pool.request().input('name', boomCode).query(
    "SELECT MinorSeq FROM _TDAUMinor WHERE CompanySeq=1 AND MajorSeq=2001 AND MinorName=@name",
  );
  if (existing.recordset.length > 0) {
    // [P3 T3 리뷰 N-1 일부] 이 경로는 INSERT 를 시도하지 않으므로 컬럼 가드 자체가 실행되지 않는다 —
    // columnsChecked를 null로 명시해 "검사했지만 0개"와 구분한다.
    return { minorSeq: Number(existing.recordset[0].MinorSeq), created: false, columnsChecked: null, columnNames: null };
  }
  // 컬럼 동적 확인 — NOT NULL·비-identity·기본값 없음 컬럼이 알려진 5종(CompanySeq/MajorSeq/MinorSeq/
  // MinorName/IsUse) 밖에 있으면 추측 삽입 대신 실패한다(verification.md — 모르면 확인 전 중단).
  const cols = await q(pool, `
    SELECT c.name, c.is_nullable, c.is_identity,
           CASE WHEN EXISTS (SELECT 1 FROM sys.default_constraints dc
                               WHERE dc.parent_object_id = c.object_id AND dc.parent_column_id = c.column_id)
                THEN 1 ELSE 0 END AS has_default
      FROM sys.columns c WHERE c.object_id = OBJECT_ID('_TDAUMinor') ORDER BY c.column_id`);
  const KNOWN = new Set(['CompanySeq', 'MajorSeq', 'MinorSeq', 'MinorName', 'IsUse']);
  const unhandled = cols.filter((c) => !KNOWN.has(c.name) && c.is_nullable === false && c.is_identity === false && c.has_default === 0);
  if (unhandled.length > 0) {
    throw new Error(`_TDAUMinor 에 알 수 없는 NOT NULL 컬럼(기본값 없음, 추측 삽입 금지): ${JSON.stringify(unhandled)}`);
  }
  const maxRow = await q(pool, 'SELECT ISNULL(MAX(MinorSeq),0) mx FROM _TDAUMinor WHERE CompanySeq=1 AND MajorSeq=2001');
  const nextSeq = Number(maxRow[0].mx) + 1;
  const insReq = pool.request();
  insReq.input('seq', nextSeq);
  insReq.input('name', boomCode);
  await insReq.query("INSERT INTO _TDAUMinor (CompanySeq, MajorSeq, MinorSeq, MinorName, IsUse) VALUES (1, 2001, @seq, @name, '1')");
  // [P3 T3 리뷰 N-1 일부] columnNames 도 리포트에 실어(columnsChecked 수만으론 "가드가 실제로 무엇을
  // 봤는지" 사후 확인이 불가능했다) 가드 발화 가능성을 아티팩트만으로 감사할 수 있게 한다.
  return { minorSeq: nextSeq, created: true, columnsChecked: cols.length, columnNames: cols.map((c) => c.name) };
}

// ---------------------------------------------------------------------------
// [P3 T3 리뷰 I-2] 붐 기종 마스터 안전망 원복 — main() 의 여러 조기 종료 경로(STEP 1 사전점검 실패·
// mustHave 표본 부재·STEP 1.6 거부 3케이스 실패·setCreate/serials BLOCKED·예외)에서 공통으로 호출한다.
// STEP 7.5(정상 경로)의 원복 SQL 을 그대로 재사용 가능하게 뽑아냈다. currentBoomMaster.created 가
// 아니거나(원래 있던 행 — 원복 대상 아님) --keep 이거나(의도적 잔재 보존, 브리프 계약) 이미 원복됐으면
// (boomMasterRestored) 아무 것도 하지 않는다 — 중복 DELETE 방지. 정리 자체가 실패해도 throw 하지
// 않는다(정리 실패로 원래 호출자의 오류 보고를 가리면 안 된다) — 대신 stderr 경고 + report 에 흔적을
// 남긴다("조용히 넘어가지 않는다").
// ---------------------------------------------------------------------------
let currentPool = null;
let currentReport = null;
let currentBoomMaster = null; // { minorSeq, created }
let boomMasterRestored = false;

async function restoreBoomMasterSafetyNet() {
  if (!currentPool || !currentBoomMaster || !currentBoomMaster.created || boomMasterRestored || args.keep) return;
  try {
    const delReq = currentPool.request();
    delReq.input('seq', currentBoomMaster.minorSeq);
    await delReq.query('DELETE FROM _TDAUMinor WHERE CompanySeq=1 AND MajorSeq=2001 AND MinorSeq=@seq');
    boomMasterRestored = true;
    console.warn(`[cleanup 안전망] 붐 기종 마스터 원복: MinorSeq=${currentBoomMaster.minorSeq} MinorName=${args.boomCode}`);
    if (currentReport) currentReport.boomMasterSafetyNetCleanup = { minorSeq: currentBoomMaster.minorSeq, ok: true };
  } catch (e) {
    console.error(`★★★ [cleanup 안전망 실패] 붐 기종 마스터 잔류 — 수동 DELETE 필요: MinorSeq=${currentBoomMaster.minorSeq} MinorName=${args.boomCode} — ${e.message} ★★★`);
    if (currentReport) currentReport.boomMasterSafetyNetCleanup = { minorSeq: currentBoomMaster.minorSeq, ok: false, error: e.message };
  }
}

// ---------------------------------------------------------------------------
// 메인
// ---------------------------------------------------------------------------
async function main() {
  const report = { args: { ...args }, serial: SERIAL, steps: {} };
  currentReport = report; // [I-2] main().catch()/restoreBoomMasterSafetyNet 이 report 를 참조할 수 있게 한다.
  const pool = await getPool();
  currentPool = pool; // [I-2] 안전망이 pool 을 참조할 수 있게 한다.

  console.log('\n=== STEP 0: 서버 단언 + 게이트 + 표준 원장 로드 + 1843 치환값 확정 ===');
  const srv = (await q(pool, 'SELECT @@SERVERNAME s, DB_NAME() d, SUSER_SNAME() u'))[0];
  console.log(`측정: ${srv.s} / ${srv.d} / ${srv.u}`);
  report.db = srv;
  if (srv.s === 'ERP-DB-MAIN') {
    console.error('\n★★★ 운영(ERP-DB-MAIN) 감지 — 즉시 중단(부분 상태 없음) ★★★');
    process.exit(1);
  }
  check('@@SERVERNAME != ERP-DB-MAIN(운영 아님)', srv.s !== 'ERP-DB-MAIN', srv.s);
  check('DB_NAME()=EVDMDEV', srv.d === 'EVDMDEV', srv.d);

  const { stdMap, names: stdNames, openTarget, absPath: stdLedgerAbs } = loadStdLedger(args.stdLedger);
  console.log(`표준 원장: ${stdLedgerAbs} (open.target=${openTarget})`);
  check('표준 원장 open.target=work', openTarget === 'work', String(openTarget));
  for (const k of ['S01', 'S02', 'S03', 'S04', 'S05', 'S06']) {
    check(`stdMap.${k} 존재`, Number.isInteger(stdMap[k]), `${k}=${stdMap[k]}(${stdNames[k]})`);
  }
  if (failures.length) { console.error('\n표준 원장 로드 실패 — 중단(DB 미접촉 단계)'); process.exit(1); }
  console.log('stdMap:', JSON.stringify(stdMap));

  try {
    await assertStdMap(pool, stdMap);
    pass('assertStdMap(S01~S06 이름 정합)');
  } catch (e) {
    fail('assertStdMap(S01~S06 이름 정합)', e.message);
    console.error('\n★★★ 표준유형 이름 불일치 — 다른 DB 원장 혼동 의심, 중단(DB 미접촉 단계) ★★★');
    process.exit(1);
  }

  const r683 = await q(pool, "SELECT ProcTypeSeq, RTRIM(ProcTypeName) n FROM _TPDProcType WHERE CompanySeq=1 AND ProcTypeSeq=683");
  check('683(Sort0 재사용 표준유형) .71 실존', r683.length === 1, JSON.stringify(r683[0]));

  let reuse1843 = args.reuse1843;
  if (!reuse1843) {
    // 브리프 기본 쿼리(683 제외) + 이번 실행이 방금 만든 S01~S06(stdMap) 도 제외한다 — 제외하지 않으면
    // "표준 6종 중 하나를 표준 6종과 무관한 Sort6 재사용값으로도 쓰는" 자기참조 혼동이 생길 수 있다.
    const excludeSeqs = [683, ...Object.values(stdMap)];
    const rr = await qIn(pool, 'x', excludeSeqs, (ph) =>
      `SELECT TOP 1 ProcTypeSeq FROM _TPDProcType WHERE CompanySeq=1 AND ProcTypeSeq NOT IN (${ph}) ORDER BY ProcTypeSeq DESC`);
    reuse1843 = rr[0]?.ProcTypeSeq;
  }
  const r1843 = await pool.request().input('seq', reuse1843).query(
    'SELECT ProcTypeSeq, RTRIM(ProcTypeName) n FROM _TPDProcType WHERE CompanySeq=1 AND ProcTypeSeq=@seq',
  );
  check(`1843 대체값(${reuse1843}) .71 실존(리허설 전용 치환, 라이브러리 코드 불변)`, r1843.recordset.length === 1, JSON.stringify(r1843.recordset[0]));
  const r1843orig = await q(pool, 'SELECT COUNT(*) n FROM _TPDProcType WHERE CompanySeq=1 AND ProcTypeSeq=1843');
  check('1843(원래 재사용값)은 .71 에 부재(치환 필요성 재확인)', Number(r1843orig[0].n) === 0, JSON.stringify(r1843orig[0]));
  report.substitution1843 = { reuse1843, name: r1843.recordset[0]?.n, original1843Present: Number(r1843orig[0].n) > 0 };
  if (failures.length) { console.error('\n표준유형/치환값 단언 실패 — 중단(DB 쓰기 없음)'); process.exit(1); }

  // (b) — Evdm_TPDProcItemAutoSetM 이 FactUnit 단일 그룹(=2, CP 붐 전용)인지 1행 기록
  const factUnitGroups = await q(pool, 'SELECT FactUnit, COUNT(*) n FROM Evdm_TPDProcItemAutoSetM WHERE CompanySeq=1 GROUP BY FactUnit');
  console.log('(b) Evdm_TPDProcItemAutoSetM FactUnit 분포:', JSON.stringify(factUnitGroups));
  report.checklist_b_factUnitGroups = factUnitGroups;

  console.log('\n=== STEP 0.5: 붐 기종 마스터(_TDAUMinor MajorSeq=2001) 존재 확인·필요시 생성 ===');
  report.narrow = report.narrow ?? {};
  let boomMaster;
  try {
    boomMaster = await ensureBoomMaster(pool, args.boomCode);
  } catch (e) {
    console.error('★ 붐 기종 마스터 생성 실패 — 중단(안전측, 다른 쓰기 전이라 부분 상태 없음):', e.message);
    report.boomMasterError = e.message;
    await writeReport(report, false);
    process.exitCode = 1;
    await pool.close();
    return;
  }
  currentBoomMaster = boomMaster; // [I-2] 이 시점부터 안전망(restoreBoomMasterSafetyNet)이 원복 대상을 인지한다.
  console.log(`붐 기종 마스터: MinorSeq=${boomMaster.minorSeq} (${boomMaster.created ? '신규 생성 — 파라미터화 INSERT, MinorSeq=MAX+1 채번(표준 기초코드 SP 미확인/미사용)' : '기존 실존'}, MinorName=${args.boomCode})`);
  report.boomMaster = {
    boomCode: args.boomCode, minorSeq: boomMaster.minorSeq, created: boomMaster.created,
    // [P3 T3 리뷰 N-1 일부] 검사 컬럼 수·목록을 리포트에 싣는다 — 이전엔 검사 컬럼 수조차 아티팩트에
    // 없어 가드가 실제로 무엇을 봤는지 사후 확인이 불가능했다.
    columnsChecked: boomMaster.columnsChecked ?? null,
    columnNames: boomMaster.columnNames ?? null,
  };
  const boomMasterCheck = await pool.request().input('seq', boomMaster.minorSeq).query(
    'SELECT COUNT(*) n FROM _TDAUMinor WHERE CompanySeq=1 AND MajorSeq=2001 AND MinorSeq=@seq',
  );
  check('붐 기종 마스터 독립 재조회(1행)', Number(boomMasterCheck.recordset[0].n) === 1, JSON.stringify(boomMasterCheck.recordset[0]));
  report.narrow.boomMaster_afterEnsure = Number(boomMasterCheck.recordset[0].n);
  if (failures.length) {
    console.error('\n붐 기종 마스터 확인 실패 — 중단');
    await restoreBoomMasterSafetyNet(); // [I-2]
    await writeReport(report, false); process.exitCode = 1; await pool.close(); return;
  }

  console.log('\n=== STEP 1: 사전 점검(존재 단언, DB 읽기만) ===');
  const modelRow = mustHave(
    (await pool.request().input('seq', args.modelSeq).query(
      'SELECT MinorSeq, RTRIM(MinorName) MinorName, IsUse FROM _TDAUMinor WHERE CompanySeq=1 AND MajorSeq=2001 AND MinorSeq=@seq',
    )).recordset,
    `기종 존재(_TDAUMinor MajorSeq=2001 MinorSeq=${args.modelSeq})`,
  );
  console.log('기종:', JSON.stringify(modelRow[0]));

  const existingItemsCount = (await pool.request().input('pfx', `CPPOP-${args.boomCode}-%`).query(
    'SELECT COUNT(*) n FROM _TDAItem WHERE CompanySeq=1 AND ItemNo LIKE @pfx',
  )).recordset[0].n;
  check(`CPPOP 접두 품목 사전 0건(CPPOP-${args.boomCode}-%)`, Number(existingItemsCount) === 0, String(existingItemsCount));

  const existingSet = await pool.request().input('m', args.modelSeq).query(
    'SELECT Seq FROM Evdm_TPDProcItemAutoSetM WHERE CompanySeq=1 AND FactUnit=2 AND ModelSeq=@m',
  );
  check('세트 사전 미존재(Evdm_TPDProcItemAutoSetM FactUnit=2)', existingSet.recordset.length === 0, JSON.stringify(existingSet.recordset));
  if (failures.length) {
    console.error('\n사전 점검 실패 — 중단(DB 쓰기 없음)');
    // [P3 T3 리뷰 I-2] process.exit(1) 대신 안전망 원복 + return — 구 버전은 여기서 즉시 프로세스가
    // 죽어 STEP 0.5 가 만든 붐 기종 마스터가 그대로 잔류했다.
    await restoreBoomMasterSafetyNet();
    await writeReport(report, false);
    process.exitCode = 1;
    await pool.close();
    return;
  }

  console.log('\n=== STEP 1.5: PRE 카운트(20테이블, CompanySeq=1) ===');
  const PRE = await countAll(pool);
  console.log(JSON.stringify(PRE, null, 2));
  report.tables_PRE = PRE;

  // =========================================================================
  // [P3 T3 Step 3] 가드 거부 3케이스 — 부작용 없는 음성 경로라 이 시점(우리 데이터 생성 전)에 둔다.
  // 각 케이스는 handleWrite 를 실제로 호출해 400/403 + 코드 + DB 무접촉(또는 삭제 0)을 라이브로 증명한다.
  // =========================================================================
  console.log('\n=== STEP 1.6: 가드 거부 3케이스(라이브, handleWrite 경유) ===');
  report.rejectionCases = {};

  // ① 게이트 OFF — CP_BOOM_FAB_WRITE_ENABLED 를 일시 해제하고 즉시 복구.
  delete process.env.CP_BOOM_FAB_WRITE_ENABLED;
  const rGateOff = await callWrite('items', { boomCode: args.boomCode, modelName: args.modelName }, true);
  check('[거부①] 게이트 OFF → status=403', rGateOff.status === 403, JSON.stringify(rGateOff));
  check('[거부①] 게이트 OFF → code=GATE_OFF', rGateOff.body?.code === 'GATE_OFF', JSON.stringify(rGateOff.body));
  process.env.CP_BOOM_FAB_WRITE_ENABLED = 'true';
  report.rejectionCases.gateOff = { status: rGateOff.status, body: rGateOff.body };
  await recount(pool, PRE, '거부① GATE_OFF 후(DB 무접촉)');

  // ② rollbackItems 에 CP 붐 스코프 밖 ItemSeq(승계원 등, 'CPPOP-' 접두 아님) — OUT_OF_SCOPE, 삭제 0.
  // 브리프 예시(승계원 'ECP77CS…')를 우선 시도하고, `.71` 에 없으면 CPPOP 접두가 아닌 임의 실존 품목으로
  // 대체한다(스코프 가드가 보는 것은 접두사뿐이라 표본 정체는 무관, 스코프 밖이기만 하면 된다).
  const foreignPrefResult = await pool.request().input('pfx', 'ECP77CS%').query(
    "SELECT TOP 1 ItemSeq, RTRIM(ItemNo) ItemNo FROM _TDAItem WHERE CompanySeq=1 AND ItemNo LIKE @pfx",
  );
  const foreignPref = foreignPrefResult.recordset.length > 0
    ? foreignPrefResult.recordset
    : mustHave(
      (await pool.request().query(
        `SELECT TOP 1 ItemSeq, RTRIM(ItemNo) ItemNo FROM _TDAItem WHERE CompanySeq=1 AND ItemNo NOT LIKE '${ITEMNO_PREFIX}-%'`,
      )).recordset,
      '거부② 표본(CP 붐 스코프 밖 실존 품목) 조회',
    );
  const foreignItem = foreignPref[0];
  console.log(`  거부② 표본: ItemSeq=${foreignItem.ItemSeq} ItemNo=${foreignItem.ItemNo}`);
  const rRBOut = await callWrite('rollbackItems', { itemSeqs: [Number(foreignItem.ItemSeq)] }, false);
  check('[거부②] rollbackItems 스코프 밖 → status=400', rRBOut.status === 400, JSON.stringify(rRBOut));
  check('[거부②] rollbackItems 스코프 밖 → code=OUT_OF_SCOPE', rRBOut.body?.code === 'OUT_OF_SCOPE', JSON.stringify(rRBOut.body));
  const foreignStill = await pool.request().input('seq', Number(foreignItem.ItemSeq)).query(
    'SELECT COUNT(*) n FROM _TDAItem WHERE CompanySeq=1 AND ItemSeq=@seq',
  );
  check('[거부②] 스코프 밖 품목 삭제되지 않음(여전히 존재)', Number(foreignStill.recordset[0].n) === 1, JSON.stringify(foreignStill.recordset[0]));
  report.rejectionCases.rollbackOutOfScope = {
    itemSeq: Number(foreignItem.ItemSeq), itemNo: foreignItem.ItemNo, status: rRBOut.status, body: rRBOut.body,
  };

  // ③ setDelete 에 FactUnit=3 세트 Seq(이 화면 스코프는 FactUnit=2) — OUT_OF_SCOPE, 삭제 0.
  const fu3Rows = mustHave(
    await q(pool, 'SELECT TOP 1 Seq FROM Evdm_TPDProcItemAutoSetM WHERE CompanySeq=1 AND FactUnit=3'),
    '거부③ 표본(FactUnit=3 세트) 조회',
  );
  const fu3Seq = Number(fu3Rows[0].Seq);
  console.log(`  거부③ 표본: Seq=${fu3Seq}(FactUnit=3)`);
  const fu3Before = await pool.request().input('seq', fu3Seq).query('SELECT COUNT(*) n FROM Evdm_TPDProcItemAutoSetD WHERE CompanySeq=1 AND Seq=@seq');
  const rSetDelOut = await callWrite('setDelete', { seq: fu3Seq }, false);
  check('[거부③] setDelete FactUnit=3 세트 → status=400', rSetDelOut.status === 400, JSON.stringify(rSetDelOut));
  check('[거부③] setDelete FactUnit=3 세트 → code=OUT_OF_SCOPE', rSetDelOut.body?.code === 'OUT_OF_SCOPE', JSON.stringify(rSetDelOut.body));
  const fu3After = await pool.request().input('seq', fu3Seq).query('SELECT COUNT(*) n FROM Evdm_TPDProcItemAutoSetD WHERE CompanySeq=1 AND Seq=@seq');
  check('[거부③] FactUnit=3 세트 D행 변동 없음', Number(fu3Before.recordset[0].n) === Number(fu3After.recordset[0].n),
    `전=${fu3Before.recordset[0].n} 후=${fu3After.recordset[0].n}`);
  report.rejectionCases.setDeleteOutOfScope = {
    seq: fu3Seq, before: Number(fu3Before.recordset[0].n), after: Number(fu3After.recordset[0].n),
    status: rSetDelOut.status, body: rSetDelOut.body,
  };

  await recount(pool, PRE, '거부 3케이스 후(items 이전 기준, 전역 20테이블 무변동)');
  if (failures.length) {
    console.error('\n가드 거부 3케이스 실패 — 중단');
    await restoreBoomMasterSafetyNet(); // [I-2]
    await writeReport(report, false); process.exitCode = 1; await pool.close(); return;
  }

  // =========================================================================
  console.log('\n=== STEP 2: ① items(품목 8건) — handleWrite(items) 경유, dryRun → 실행 ===');
  const itemsPayload = { boomCode: args.boomCode, modelName: args.modelName };
  const rItemsDry = await callWrite('items', itemsPayload, true);
  check('items dryRun status=200', rItemsDry.status === 200, JSON.stringify({ status: rItemsDry.status, code: rItemsDry.body?.code }));
  check('items dryRun ok:true, dryRun:true', rItemsDry.body?.ok === true && rItemsDry.body?.dryRun === true, JSON.stringify(rItemsDry.body));
  await recount(pool, PRE, 'items dryRun 후');

  const rItems = await callWrite('items', itemsPayload, false);
  check('items 실행 status=200', rItems.status === 200, JSON.stringify({ status: rItems.status, code: rItems.body?.code }));
  check('items 실행 ok:true', rItems.body?.ok === true, JSON.stringify(rItems.body));
  report.steps.items = { dryRun: rItemsDry.body, commit: rItems.body };

  const templateSpec = boomItems(args.boomCode, args.modelName, args.modelSeq); // sort/item_no 정본(순수함수, DB 무접촉)
  const templateNos = templateSpec.map((t) => t.item_no);
  const templateReq = pool.request();
  const templatePh = inParams('n', templateNos, templateReq);
  const templateRows = mustHave(
    (await templateReq.query(`SELECT ItemSeq, RTRIM(ItemNo) ItemNo, AssetSeq FROM _TDAItem WHERE CompanySeq=1 AND ItemNo IN (${templatePh})`)).recordset,
    '방금 생성한 템플릿 품목 8건 재조회',
  );
  check('템플릿 품목 8건 생성 확인(독립 재조회)', templateRows.length === 8, `${templateRows.length}건`);
  check('템플릿 품목 전부 AssetSeq=4(D1)', templateRows.every((r) => Number(r.AssetSeq) === 4), JSON.stringify(templateRows.map((r) => r.AssetSeq)));
  const itemsBySort = {};
  const byNo = new Map(templateRows.map((r) => [r.ItemNo.trim(), r]));
  for (const t of templateSpec) {
    const found = byNo.get(t.item_no);
    if (found) itemsBySort[t.sort] = { ItemSeq: Number(found.ItemSeq) };
  }
  check('itemsBySort 8건 전부 매핑됨', Object.keys(itemsBySort).length === 8, JSON.stringify(itemsBySort));
  const templateItemSeqs = templateRows.map((r) => Number(r.ItemSeq));

  const itemsExpectedDelta = scaleDelta(ITEM_DELTA_PER_ROW, 8);
  const afterItems = await recount(pool, PRE, 'items 실행 후(8건 발자국)', itemsExpectedDelta);
  report.tables_afterItems = afterItems;

  // F-11(T7 보강) — 전역 COUNT(*) 만으로는 공유 개발DB 의 다른 세션 쓰기가 판정을 오염시킬 수 있다.
  // 이번 8건(templateItemSeqs)에 ItemSeq IN(...) 으로 좁힌 대조를 병기한다.
  // (report.narrow 는 STEP 0.5 에서 이미 초기화됨 — 여기서 재초기화하면 boomMaster_afterEnsure 를 지운다.)
  const unitTemplateAfterItems = await qIn(pool, 'ut', templateItemSeqs, (ph) => `SELECT COUNT(*) n FROM _TDAItemUnit WHERE CompanySeq=1 AND ItemSeq IN (${ph})`);
  const unitTemplateAfterItemsN = Number(unitTemplateAfterItems[0].n);
  check('[F-11 좁힌대조] 템플릿 8건 ItemSeq 스코프 _TDAItemUnit > 0(items 직후)', unitTemplateAfterItemsN > 0, `${unitTemplateAfterItemsN}`);
  report.narrow.itemUnit_template_afterItems = unitTemplateAfterItemsN;

  // =========================================================================
  // [P3 T3 Step 1/2] --via-api 이면 setCreate 도 handleWrite 경유(가드 7단계 → assertStdMap → EXISTS →
  // ITEMS_MISSING → execCpBoomChainSeq). 1843 치환은 setDRows 의 stdMap 오버라이드(Step 1 라이브러리 수정)로
  // 승격됐으므로 API 경로에서도 setDRows() 결과를 사후 가로챌 필요가 없다 — payload.stdMap 에 '1843' 키를
  // 실어 보내는 것으로 충분하다(라이브러리 코드 불변). --via-api 없으면 회차16/17 과 동일하게
  // execCpBoomChainSeq 직접 호출(구 방식, 하위호환 유지).
  // =========================================================================
  if (args.viaApi) {
    console.log('\n=== STEP 3: ② setCreate(세트 M+D) — handleWrite(setCreate) 경유(--via-api) ===');
    const setCreatePayload = {
      modelSeq: args.modelSeq, boomCode: args.boomCode, modelName: args.modelName,
      stdMap: { ...stdMap, 1843: reuse1843 }, // Step 1: 치환을 stdMap 단계로 승격(라이브러리 코드 불변)
    };
    const rSetDry = await callWrite('setCreate', setCreatePayload, true);
    check('setCreate(API) dryRun status=200', rSetDry.status === 200, JSON.stringify({ status: rSetDry.status, code: rSetDry.body?.code }));
    check('setCreate(API) dryRun ok:true, dryRun:true', rSetDry.body?.ok === true && rSetDry.body?.dryRun === true, JSON.stringify(rSetDry.body));
    await recount(pool, PRE, 'setCreate(API) dryRun 후(items 이후 기준)', itemsExpectedDelta);

    const rSet = await callWrite('setCreate', setCreatePayload, false);
    check('setCreate(API) 실행 status=200', rSet.status === 200, JSON.stringify({ status: rSet.status, code: rSet.body?.code }));
    check('setCreate(API) 실행 ok:true', rSet.body?.ok === true, JSON.stringify(rSet.body));
    report.steps.setCreate = { viaApi: true, dryRun: rSetDry.body, commit: rSet.body };
    if (rSet.body?.ok !== true) {
      console.error('\n★★★ setCreate(API) 실행 실패 — 부분 상태(품목 8건) 존재, 중단·BLOCKED 보고 필요 ★★★');
      report.blocked = { at: 'setCreate', result: rSet.body };
      await restoreBoomMasterSafetyNet(); // [I-2]
      await writeReport(report, false);
      process.exitCode = 1;
      await pool.close();
      return;
    }
  } else {
    console.log('\n=== STEP 3: ② setCreate(세트 M+D) — execCpBoomChainSeq 직접 호출(1843 치환 때문에 API 우회, 구 방식) ===');
    const setLedger = openLedger(undefined, `${args.boomCode}-setCreate`, `${srv.s}/${srv.d}`);
    const setSteps = () => [
      { action: 'setM', rows: [setMRow(args.modelSeq)] },
      {
        action: 'setD',
        rowsFn: (prev) => {
          const rows = setDRows(prev[0].Seq, args.modelSeq, itemsBySort, stdMap);
          // ★ T6 리허설 전용 치환(브리프 지시, 라이브러리 코드 불변) — .71 에 없는 1843 만 바꾼다.
          return rows.map((r) => (r.ProcTypeSeq === 1843 ? { ...r, ProcTypeSeq: reuse1843 } : r));
        },
      },
    ];

    const rSetDry = await execCpBoomChainSeq(pool, setSteps(), USER_SEQ, { dryRun: true, ledger: setLedger });
    check('setCreate dryRun ok:true, dryRun:true', rSetDry.ok === true && rSetDry.dryRun === true, JSON.stringify({ ok: rSetDry.ok, code: rSetDry.code, dryRun: rSetDry.dryRun }));
    await recount(pool, PRE, 'setCreate dryRun 후(items 이후 기준)', itemsExpectedDelta);

    const rSet = await execCpBoomChainSeq(pool, setSteps(), USER_SEQ, { ledger: setLedger });
    check('setCreate 실행 ok:true', rSet.ok === true, JSON.stringify({ ok: rSet.ok, code: rSet.code, message: rSet.message }));
    report.steps.setCreate = { dryRun: { ok: rSetDry.ok, code: rSetDry.code }, commit: { ok: rSet.ok, code: rSet.code, rows: rSet.rows } };
    if (!rSet.ok) {
      console.error('\n★★★ setCreate 실행 실패 — 부분 상태(품목 8건) 존재, 중단·BLOCKED 보고 필요 ★★★');
      report.blocked = { at: 'setCreate', result: rSet };
      await restoreBoomMasterSafetyNet(); // [I-2]
      await writeReport(report, false);
      process.exitCode = 1;
      await pool.close();
      return;
    }
  }

  const setRow = mustHave(
    (await pool.request().input('m', args.modelSeq).query(
      'SELECT Seq, FactUnit, ModelSeq FROM Evdm_TPDProcItemAutoSetM WHERE CompanySeq=1 AND FactUnit=2 AND ModelSeq=@m',
    )).recordset,
    '방금 생성한 세트 헤더 재조회',
  );
  const setSeq = Number(setRow[0].Seq);
  console.log(`세트 Seq=${setSeq}`);

  const setDRowsCheck = mustHave(
    (await pool.request().input('seq', setSeq).query(
      `SELECT D.Sort, D.ItemSeq, D.ProcTypeSeq, I.AssetSeq
         FROM Evdm_TPDProcItemAutoSetD D JOIN _TDAItem I ON I.CompanySeq=D.CompanySeq AND I.ItemSeq=D.ItemSeq
        WHERE D.CompanySeq=1 AND D.Seq=@seq ORDER BY D.Sort`,
    )).recordset,
    '세트 D 8행 재조회',
  );
  check('세트 D 8행', setDRowsCheck.length === 8, `${setDRowsCheck.length}행`);
  check('세트 D Sort=0 정확히 1행', setDRowsCheck.filter((r) => Number(r.Sort) === 0).length === 1, JSON.stringify(setDRowsCheck.map((r) => r.Sort)));
  check('세트 D 8행 전부 _TDAItem.AssetSeq=4', setDRowsCheck.every((r) => Number(r.AssetSeq) === 4), JSON.stringify(setDRowsCheck.map((r) => [r.Sort, r.AssetSeq])));
  const sort6Row = setDRowsCheck.find((r) => Number(r.Sort) === 6);
  check(`세트 D Sort=6 의 ProcTypeSeq 가 치환값(${reuse1843})으로 저장됨(1843 아님)`, sort6Row && Number(sort6Row.ProcTypeSeq) === reuse1843, JSON.stringify(sort6Row));
  const sort0Row = setDRowsCheck.find((r) => Number(r.Sort) === 0);
  check('세트 D Sort=0 의 ProcTypeSeq=683(재사용, 치환 대상 아님)', sort0Row && Number(sort0Row.ProcTypeSeq) === 683, JSON.stringify(sort0Row));

  const setExpectedDelta = addDelta(itemsExpectedDelta, { Evdm_TPDProcItemAutoSetM: 1, Evdm_TPDProcItemAutoSetD: 8 });
  const afterSet = await recount(pool, PRE, 'setCreate 실행 후(세트 M+D 발자국)', setExpectedDelta);
  report.tables_afterSet = afterSet;

  // =========================================================================
  console.log('\n=== STEP 4: ③ serials(호기 1건) — handleWrite(serials) 경유(Query→adapter→Check→Save), dryRun → 실행 ===');
  const serialsPayload = { seq: setSeq, serialFrom: SERIAL, serialTo: SERIAL };
  const rSerialsDry = await callWrite('serials', serialsPayload, true);
  check('serials dryRun status=200', rSerialsDry.status === 200, JSON.stringify({ status: rSerialsDry.status, code: rSerialsDry.body?.code, error: rSerialsDry.body?.error }));
  check('serials dryRun ok:true, dryRun:true', rSerialsDry.body?.ok === true && rSerialsDry.body?.dryRun === true, JSON.stringify(rSerialsDry.body));
  await recount(pool, PRE, 'serials dryRun 후(세트 이후 기준)', setExpectedDelta);

  const rSerials = await callWrite('serials', serialsPayload, false);
  check('serials 실행 status=200', rSerials.status === 200, JSON.stringify({ status: rSerials.status, code: rSerials.body?.code, error: rSerials.body?.error }));
  check('serials 실행 ok:true', rSerials.body?.ok === true, JSON.stringify(rSerials.body));
  report.steps.serials = { dryRun: rSerialsDry.body, commit: rSerials.body };
  if (rSerials.body?.ok !== true) {
    console.error('\n★★★ serials 실행 실패 — 부분 상태(품목+세트) 존재, 중단·BLOCKED 보고 필요 ★★★');
    report.blocked = { at: 'serials', result: rSerials.body };
    await restoreBoomMasterSafetyNet(); // [I-2]
    await writeReport(report, false);
    process.exitCode = 1;
    await pool.close();
    return;
  }

  console.log('\n=== STEP 5: 검산(독립 재조회) ===');
  const hostPfx = `CPPOP-${args.boomCode}-%#${SERIAL}`;
  const hostReq = pool.request();
  hostReq.input('pfx', hostPfx);
  const hostRows = mustHave(
    (await hostReq.query('SELECT ItemSeq, RTRIM(ItemNo) ItemNo FROM _TDAItem WHERE CompanySeq=1 AND ItemNo LIKE @pfx')).recordset,
    `호기 품목 재조회(${hostPfx})`,
  );
  check(`호기 품목 8건(${hostPfx})`, hostRows.length === 8, `${hostRows.length}건 — ${JSON.stringify(hostRows.map((r) => r.ItemNo))}`);
  const parentHost = hostRows.find((r) => r.ItemNo.trim().endsWith(`-0001#${SERIAL}`));
  check('호기 부모(Sort0, 접미 -0001#호기) 식별됨', !!parentHost, JSON.stringify(parentHost));
  const childHostItemSeqs = hostRows.filter((r) => r !== parentHost).map((r) => Number(r.ItemSeq));
  const allHostItemSeqs = hostRows.map((r) => Number(r.ItemSeq));
  check('호기 자식 7건', childHostItemSeqs.length === 7, `${childHostItemSeqs.length}건`);

  if (parentHost && childHostItemSeqs.length === 7) {
    const parentSeq = Number(parentHost.ItemSeq);
    const bomRows = await qIn(pool, 'c', childHostItemSeqs, (ph) =>
      `SELECT COUNT(*) n FROM _TPDBOM WHERE CompanySeq=1 AND ItemSeq=${parentSeq} AND SubItemSeq IN (${ph})`);
    check('_TPDBOM 부모(Sort0 호기)→자식 7행', Number(bomRows[0].n) === 7, JSON.stringify(bomRows[0]));

    const bomMgmtRows = await qIn(pool, 'a', allHostItemSeqs, (ph) =>
      `SELECT COUNT(*) n FROM _TPDBOMManagement WHERE CompanySeq=1 AND ItemSeq IN (${ph})`);
    check('_TPDBOMManagement 8(호기 전부)', Number(bomMgmtRows[0].n) === 8, JSON.stringify(bomMgmtRows[0]));

    const procRevRows = await qIn(pool, 'a', allHostItemSeqs, (ph) =>
      `SELECT COUNT(*) n FROM _TPDROUItemProcRev WHERE CompanySeq=1 AND ItemSeq IN (${ph})`);
    check('_TPDROUItemProcRev 8(호기 전부)', Number(procRevRows[0].n) === 8, JSON.stringify(procRevRows[0]));

    const procWCRows = await qIn(pool, 'a', allHostItemSeqs, (ph) =>
      `SELECT COUNT(*) n FROM _TPDROUItemProcWC WHERE CompanySeq=1 AND ItemSeq IN (${ph})`);
    check('_TPDROUItemProcWC 8(호기 전부)', Number(procWCRows[0].n) === 8, JSON.stringify(procWCRows[0]));

    const procRevFURows = await qIn(pool, 'a', allHostItemSeqs, (ph) =>
      `SELECT COUNT(*) n FROM _TPDROUItemProcRevFactUnit WHERE CompanySeq=1 AND ItemSeq IN (${ph})`);
    check('_TPDROUItemProcRevFactUnit 8(호기 전부)', Number(procRevFURows[0].n) === 8, JSON.stringify(procRevFURows[0]));

    // _TPDROUItemProcMat — 3-way UNION 이라 정확한 기대치가 문서상 확정적이지 않다("부모 7+자식 자기행").
    // soft 관측(check, exit 없음) — 실측값을 리포트에 남긴다.
    const procMatRows = await qIn(pool, 'a', allHostItemSeqs, (ph) =>
      `SELECT COUNT(*) n FROM _TPDROUItemProcMat WHERE CompanySeq=1 AND (ItemSeq IN (${ph}) OR MatItemSeq IN (${ph}))`);
    check('_TPDROUItemProcMat 실측(기대 "부모7+자식자기행"=14, 관측치 기록)', Number(procMatRows[0].n) === 14, `실측=${procMatRows[0].n}`);

    report.footprint_serials = {
      parentHostItemSeq: parentSeq, childHostItemSeqs, allHostItemSeqs,
      bom_parent_to_child: Number(bomRows[0].n), bomManagement: Number(bomMgmtRows[0].n),
      procRev: Number(procRevRows[0].n), procWC: Number(procWCRows[0].n), procRevFactUnit: Number(procRevFURows[0].n),
      procMat_observed: Number(procMatRows[0].n),
    };
  }

  const serialsExpectedDeltaItemsOnly = scaleDelta(ITEM_DELTA_PER_ROW, 8); // 호기 8건도 품목이므로 동일 패턴 재적용
  const serialsExpectedDelta = addDelta(setExpectedDelta, serialsExpectedDeltaItemsOnly, {
    _TPDBOM: 7, _TPDBOMManagement: 8, _TPDROUItemProcRev: 8, _TPDROUItemProcWC: 8, _TPDROUItemProcRevFactUnit: 8,
    _TPDROUItemProcMat: report.footprint_serials?.procMat_observed ?? 0,
  });
  const afterSerials = await recount(pool, PRE, 'serials 실행 후(전체 발자국, ProcMat 는 관측치 사용)', serialsExpectedDelta);
  report.tables_afterSerials = afterSerials;

  // F-11(T7 보강) — 호기 8건(allHostItemSeqs) ItemSeq 스코프 대조(전역 오염 면역).
  const unitHostAfterSerials = await qIn(pool, 'uh', allHostItemSeqs, (ph) => `SELECT COUNT(*) n FROM _TDAItemUnit WHERE CompanySeq=1 AND ItemSeq IN (${ph})`);
  const unitHostAfterSerialsN = Number(unitHostAfterSerials[0].n);
  check('[F-11 좁힌대조] 호기 8건 ItemSeq 스코프 _TDAItemUnit > 0(serials 직후)', unitHostAfterSerialsN > 0, `${unitHostAfterSerialsN}`);
  report.narrow.itemUnit_host_afterSerials = unitHostAfterSerialsN;

  // =========================================================================
  if (args.keep) {
    console.log('\n=== --keep — 역순 원복·NET-ZERO 재확인 생략(잔재 존재, 수동 원복 필요) ===');
    console.log(`잔재 요약: 템플릿 ItemSeq=${JSON.stringify(templateItemSeqs)} 세트 Seq=${setSeq} 호기 ItemSeq=${JSON.stringify(allHostItemSeqs)} stdMap 원장=${stdLedgerAbs}`);
    if (boomMaster.created) console.log(`붐 기종 마스터도 원복 생략됨(수동 DELETE 필요): _TDAUMinor MinorSeq=${boomMaster.minorSeq} MinorName=${args.boomCode}`);
    report.kept = {
      templateItemSeqs, setSeq, hostItemSeqs: allHostItemSeqs, stdLedger: stdLedgerAbs,
      boomMaster: boomMaster.created ? { minorSeq: boomMaster.minorSeq, boomCode: args.boomCode, needsManualRestore: true } : null,
    };
    await writeReport(report, true);
    await pool.close();
    console.log('\n== REHEARSAL(①②③ 부분) 완료, --keep 로 원복 생략 ==');
    return;
  }

  console.log('\n=== STEP 6: 역순 원복 — serialsDelete → setDelete → rollbackItems → 파이썬 std_proctype 원복 ===');

  const serialsDeletePayload = { itemSeqs: allHostItemSeqs };
  const rSDelDry = await callWrite('serialsDelete', serialsDeletePayload, true);
  check('serialsDelete dryRun status=200', rSDelDry.status === 200, JSON.stringify({ status: rSDelDry.status, code: rSDelDry.body?.code }));
  check('serialsDelete dryRun ok:true, dryRun:true', rSDelDry.body?.ok === true && rSDelDry.body?.dryRun === true, JSON.stringify(rSDelDry.body));
  await recount(pool, PRE, 'serialsDelete dryRun 후(serials 이후 기준)', serialsExpectedDelta);

  const rSDel = await callWrite('serialsDelete', serialsDeletePayload, false);
  check('serialsDelete 실행 status=200', rSDel.status === 200, JSON.stringify({ status: rSDel.status, code: rSDel.body?.code, error: rSDel.body?.error }));
  check('(a) serialsDelete 정상경로: 스코프 가드 통과 + ok:true', rSDel.body?.ok === true, JSON.stringify(rSDel.body));
  check('(a) serialsDelete Deleted_TDAItem=8', Number(rSDel.body?.rows?.[0]?.Deleted_TDAItem ?? rSDel.body?.rows?.find((r) => r.Deleted_TDAItem !== undefined)?.Deleted_TDAItem) === 8,
    JSON.stringify(rSDel.body?.rows?.[0]));
  report.steps.serialsDelete = { dryRun: rSDelDry.body, commit: rSDel.body };
  const afterSDel = await recount(pool, PRE, 'serialsDelete 실행 후(세트 이후 기준으로 복귀)', setExpectedDelta);
  report.tables_afterSerialsDelete = afterSDel;

  // F-11(T7 보강) — 호기 8건 ItemSeq 스코프 _TDAItemUnit=0 + ItemNo LIKE 호기패턴 잔재=0(전역 오염 면역).
  // 이 SP(EVDM_SPDProcItemAutoCreateDelete_WEB, T3 신규)는 애초에 verbatim 계승 버그와 무관 — 참고용 대조.
  const unitHostAfterSDel = await qIn(pool, 'uhd', allHostItemSeqs, (ph) => `SELECT COUNT(*) n FROM _TDAItemUnit WHERE CompanySeq=1 AND ItemSeq IN (${ph})`);
  check('[F-11 좁힌대조] 호기 8건 ItemSeq 스코프 _TDAItemUnit=0(serialsDelete 직후)', Number(unitHostAfterSDel[0].n) === 0, `${unitHostAfterSDel[0].n}`);
  report.narrow.itemUnit_host_afterSerialsDelete = Number(unitHostAfterSDel[0].n);
  const itemNoHostAfterSDel = await pool.request().input('pfx', hostPfx).query('SELECT COUNT(*) n FROM _TDAItem WHERE CompanySeq=1 AND ItemNo LIKE @pfx');
  check('[F-11 좁힌대조] ItemNo LIKE 호기패턴 잔재=0(serialsDelete 직후)', Number(itemNoHostAfterSDel.recordset[0].n) === 0, JSON.stringify(itemNoHostAfterSDel.recordset[0]));
  report.narrow.itemNo_host_afterSerialsDelete = Number(itemNoHostAfterSDel.recordset[0].n);

  const setDeletePayload = { seq: setSeq };
  const rSetDelDry = await callWrite('setDelete', setDeletePayload, true);
  check('setDelete dryRun status=200', rSetDelDry.status === 200, JSON.stringify({ status: rSetDelDry.status, code: rSetDelDry.body?.code }));
  check('setDelete dryRun ok:true, dryRun:true', rSetDelDry.body?.ok === true && rSetDelDry.body?.dryRun === true, JSON.stringify(rSetDelDry.body));
  await recount(pool, PRE, 'setDelete dryRun 후(items 이후 기준+세트)', setExpectedDelta);

  const rSetDel = await callWrite('setDelete', setDeletePayload, false);
  check('setDelete 실행 status=200', rSetDel.status === 200, JSON.stringify({ status: rSetDel.status, code: rSetDel.body?.code, error: rSetDel.body?.error }));
  check('setDelete 실행 ok:true', rSetDel.body?.ok === true, JSON.stringify(rSetDel.body));
  report.steps.setDelete = { dryRun: rSetDelDry.body, commit: rSetDel.body };
  const afterSetDel = await recount(pool, PRE, 'setDelete 실행 후(items 기준으로 복귀)', itemsExpectedDelta);
  report.tables_afterSetDelete = afterSetDel;

  // F-11(T7 보강) — Seq=이번세트 스코프 대조(전역 오염 면역).
  const setDAfterDel = await pool.request().input('seq', setSeq).query('SELECT COUNT(*) n FROM Evdm_TPDProcItemAutoSetD WHERE CompanySeq=1 AND Seq=@seq');
  check('[F-11 좁힌대조] Seq=이번세트 스코프 Evdm_TPDProcItemAutoSetD=0(setDelete 직후)', Number(setDAfterDel.recordset[0].n) === 0, JSON.stringify(setDAfterDel.recordset[0]));
  report.narrow.setD_afterSetDelete = Number(setDAfterDel.recordset[0].n);
  const setMAfterDel = await pool.request().input('seq', setSeq).query('SELECT COUNT(*) n FROM Evdm_TPDProcItemAutoSetM WHERE CompanySeq=1 AND Seq=@seq');
  check('[F-11 좁힌대조] Seq=이번세트 스코프 Evdm_TPDProcItemAutoSetM=0(setDelete 직후)', Number(setMAfterDel.recordset[0].n) === 0, JSON.stringify(setMAfterDel.recordset[0]));
  report.narrow.setM_afterSetDelete = Number(setMAfterDel.recordset[0].n);

  const rollbackItemsPayload = { itemSeqs: templateItemSeqs };
  const rRBDry = await callWrite('rollbackItems', rollbackItemsPayload, true);
  check('rollbackItems dryRun status=200', rRBDry.status === 200, JSON.stringify({ status: rRBDry.status, code: rRBDry.body?.code }));
  check('rollbackItems dryRun ok:true, dryRun:true', rRBDry.body?.ok === true && rRBDry.body?.dryRun === true, JSON.stringify(rRBDry.body));
  await recount(pool, PRE, 'rollbackItems dryRun 후(items 기준)', itemsExpectedDelta);

  const rRB = await callWrite('rollbackItems', rollbackItemsPayload, false);
  check('rollbackItems 실행 status=200', rRB.status === 200, JSON.stringify({ status: rRB.status, code: rRB.body?.code, error: rRB.body?.error }));
  check('rollbackItems 실행 ok:true', rRB.body?.ok === true, JSON.stringify(rRB.body));
  report.steps.rollbackItems = { dryRun: rRBDry.body, commit: rRB.body };
  const afterRB = await recount(pool, PRE, 'rollbackItems 실행 후(PRE 로 복귀)');
  report.tables_afterRollbackItems = afterRB;

  // ★ F-11(T7 보강) — 이번 회차의 핵심 검증: `_SDAItemUploadSave_WEB` D 경로 `DELETE _TDAItemUnit` 조인
  // 대상 수정(원문 JOIN _TDAItemClass → JOIN _TDAItemUnit)이 실제로 이 SP 를 거치는 rollbackItems 에서
  // 고아 행을 남기지 않는지 ItemSeq 스코프로 직접 검증한다. 회차16 은 이 값이 8(고아 잔존)이었다 —
  // 전역 COUNT(*) 만으로는 공유 개발DB 오염과 구분이 안 되므로 템플릿 8건 ItemSeq IN(...) 으로 좁힌다.
  const unitTemplateAfterRB = await qIn(pool, 'utr', templateItemSeqs, (ph) => `SELECT COUNT(*) n FROM _TDAItemUnit WHERE CompanySeq=1 AND ItemSeq IN (${ph})`);
  check('★[F-11 핵심] 템플릿 8건 ItemSeq 스코프 _TDAItemUnit=0(rollbackItems 직후 — T7 수정 검증, 회차16 은 8)',
    Number(unitTemplateAfterRB[0].n) === 0, `${unitTemplateAfterRB[0].n}`);
  report.narrow.itemUnit_template_afterRollbackItems = Number(unitTemplateAfterRB[0].n);
  const itemNoTemplateAfterRB = await pool.request().input('pfx', `CPPOP-${args.boomCode}-%`).query(
    'SELECT COUNT(*) n FROM _TDAItem WHERE CompanySeq=1 AND ItemNo LIKE @pfx',
  );
  check('[F-11 좁힌대조] ItemNo LIKE 템플릿패턴 잔재=0(rollbackItems 직후)', Number(itemNoTemplateAfterRB.recordset[0].n) === 0, JSON.stringify(itemNoTemplateAfterRB.recordset[0]));
  report.narrow.itemNo_template_afterRollbackItems = Number(itemNoTemplateAfterRB.recordset[0].n);

  console.log('\n=== STEP 7: 파이썬 std_proctype --rollback-ledger (표준 유형 6종 원복) ===');
  let pyOut = '';
  let pyOk = false;
  try {
    pyOut = runPython(['-m', 'tools.fe_ladder_register.std_proctype', '--target', 'work', '--rules', 'cp', '--rollback-ledger', args.stdLedger]);
    pyOk = /\[rollback-only\]/.test(pyOut);
    console.log(pyOut.trim());
  } catch (e) {
    pyOut = `${e.stdout ?? ''}\n${e.stderr ?? ''}`.trim();
    console.error('★ 파이썬 원복 실패:', e.message, pyOut);
  }
  check('파이썬 std_proctype 원복 실행됨([rollback-only] 출력)', pyOk, pyOut.slice(0, 400));
  report.steps.std_rollback = { ok: pyOk, output: pyOut.slice(0, 2000) };

  const stdBetween = await q(pool, `SELECT COUNT(*) n FROM _TPDProcType WHERE CompanySeq=1 AND ProcTypeSeq IN (${Object.values(stdMap).join(',')})`);
  check('표준 6종(S01~S06) 원복 후 0행', Number(stdBetween[0].n) === 0, JSON.stringify(stdBetween[0]));

  console.log('\n=== STEP 7.5: 붐 기종 마스터(_TDAUMinor) 원복 ===');
  if (boomMaster.created) {
    const delReq = pool.request();
    delReq.input('seq', boomMaster.minorSeq);
    await delReq.query('DELETE FROM _TDAUMinor WHERE CompanySeq=1 AND MajorSeq=2001 AND MinorSeq=@seq');
    boomMasterRestored = true; // [I-2] 안전망이 이후(있다면) 중복 DELETE 를 시도하지 않도록 표시.
    const afterBoomDel = await pool.request().input('seq', boomMaster.minorSeq).query(
      'SELECT COUNT(*) n FROM _TDAUMinor WHERE CompanySeq=1 AND MajorSeq=2001 AND MinorSeq=@seq',
    );
    check('붐 기종 마스터 원복 확인(0행)', Number(afterBoomDel.recordset[0].n) === 0, JSON.stringify(afterBoomDel.recordset[0]));
    report.narrow.boomMaster_afterRestore = Number(afterBoomDel.recordset[0].n);
  } else {
    // [P3 T3 리뷰 I-2] "n/a(preexisting)"가 조용한 통과로 읽히지 않도록 경고를 남긴다 — 이 경로는 이
    // 실행만으로는 "진짜 사전 존재"와 "이전 회차가 원복 못 하고 남긴 잔재"를 구분할 수 없다(FAIL 로
    // 만들지는 않는다 — 진짜 사전 존재일 수도 있어 그러면 오탐이 된다).
    console.warn(`⚠ 붐 기종 마스터가 이미 존재했다(이번 리허설이 만든 것 아님, 좁힌 대조 무검증) — 이전 회차의 미원복 잔재일 가능성을 배제할 수 없다: MinorSeq=${boomMaster.minorSeq} MinorName=${args.boomCode}`);
    report.narrow.boomMaster_afterRestore = 'n/a(preexisting)';
    report.narrow.boomMaster_preexistingWarning = true;
  }

  console.log('\n=== STEP 8: NET-ZERO — 20테이블 POST == PRE + CPPOP/#호기 잔재 0 ===');
  const POST = await countAll(pool);
  console.log(JSON.stringify(POST, null, 2));
  report.tables_POST = POST;
  const netZeroOk = check('POST == PRE(20테이블 전항목, 같은 술어)', sameCounts(PRE, POST), `PRE=${JSON.stringify(PRE)} POST=${JSON.stringify(POST)}`);

  const residualCppop = (await pool.request().input('pfx', `CPPOP-${args.boomCode}-%`).query(
    'SELECT COUNT(*) n FROM _TDAItem WHERE CompanySeq=1 AND ItemNo LIKE @pfx',
  )).recordset[0].n;
  check(`CPPOP 접두 품목 잔재 0(CPPOP-${args.boomCode}-%)`, Number(residualCppop) === 0, String(residualCppop));
  const residualHost = (await pool.request().input('pfx', hostPfx).query(
    'SELECT COUNT(*) n FROM _TDAItem WHERE CompanySeq=1 AND ItemNo LIKE @pfx',
  )).recordset[0].n;
  check(`호기(#${SERIAL}) 잔재 0`, Number(residualHost) === 0, String(residualHost));

  report.net_zero = netZeroOk;

  console.log(`\n=== 요약: ${failures.length === 0 ? 'ALL PASS' : `${failures.length}건 FAIL`} ===`);
  if (failures.length) {
    console.log('FAIL 목록:', failures.join(' | '));
  }
  await writeReport(report, true);
  await pool.close();
  if (failures.length) {
    console.log('\n== REHEARSAL DONE_WITH_CONCERNS (일부 검산 실패, NET-ZERO는 위 표 참조) ==');
    process.exitCode = 1;
  } else {
    console.log('\n== REHEARSAL ALL PASS ==');
  }
}

async function writeReport(report, completed) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outDir = path.join(FRONTEND_DIR, 'runs', 'cp-boom-fab');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, `report_rehearse_work_${stamp}.json`);
  report.completed = completed;
  report.failures = failures;
  report.generatedAt = new Date().toISOString();
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(`리포트: ${outPath}`);
}

main().catch(async (e) => {
  console.error('\n★★★ 스크립트 예외 종료 — 부분 상태 존재 가능, BLOCKED 보고 필요 ★★★');
  console.error(e);
  // [P3 T3 리뷰 I-2] 이 catch 가 최종 안전망이다 — main() 내부의 process.exit(1) 을 전부 throw/return
  // 기반으로 정리했으므로(mustHave() 표본부재 throw 포함) 여기로 오는 모든 예외가 이 경로를 거친다.
  // currentPool/currentBoomMaster/currentReport 는 main() 이 진행하며 세팅한 모듈 스코프 상태.
  try {
    await restoreBoomMasterSafetyNet();
  } catch (cleanupErr) {
    console.error('★ 안전망 원복 중 추가 예외(무시하고 계속):', cleanupErr.message);
  }
  if (currentReport) {
    currentReport.exception = { message: e?.message ?? String(e), stack: e?.stack };
    try { await writeReport(currentReport, false); } catch { /* best-effort — 리포트 작성 실패로 종료를 막지 않는다 */ }
  }
  if (currentPool) {
    try { await currentPool.close(); } catch { /* 이미 닫혔거나 닫기 자체가 실패해도 종료를 막지 않는다 */ }
  }
  process.exitCode = 1;
});
