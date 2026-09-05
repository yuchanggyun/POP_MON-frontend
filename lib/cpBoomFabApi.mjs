// frontend/lib/cpBoomFabApi.mjs — CP 붐 제관 웹 P2 Task 5: API 라우트 로직.
// 요구사항 정본: .superpowers/sdd/cpw2-task-5-brief.md
// 라우트(pages/api/cp-boom-fab/*.ts)는 이 파일의 handleModels/handleSets/handleWrite를 그대로 호출하는
// 얇은 어댑터다 — node --test 로 .ts 를 직접 import 할 수 없어(ts-node/loader 미구성, 이 코드베이스에
// lib/*.mjs 가 .ts 를 import 하는 선례 없음) 라우트 로직 전체를 여기 .mjs 로 분리했다. GET 라우트의
// assertGet/noStore/sendError 는 pages/api/bom-hub-mgmt/_shared.ts 관행을 이 파일 안에 로컬로 재구현한다
// (cross ts/mjs import 불가 — 위 사유와 동일).
//
// deps 주입 — 기본값은 실제 모듈, 테스트는 DB 미접속 스텁으로 교체:
//   getPool, requireSession, sameOrigin, fetchUserPgmSecu, isWriteEnabled, withLock,
//   exec(단일 체인), execSeq(다단 체인, setCreate/setDelete 전용), execQuery(serials 조회), openLedger.
import { getPool } from './db.mjs';
import { requireSession } from './erp/reqSession.mjs';
import { sameOrigin } from './erp/guard.mjs';
import { fetchUserPgmSecu } from './erp/menu.mjs';
import { execQuerySp, isDevDb } from './ksXml.mjs';
import { openLedger } from './cpBoomFabLedger.mjs';
import {
  CP_BOOM_FAB_PGM, isCpBoomWriteEnabled, withCpBoomLock,
  execCpBoomChain, execCpBoomChainSeq,
  itemRowsFor, setMRow, setDRows, serialRowsFromQuery, serialDeleteRows,
  assertStdMap, STD_NAMES_EXPECTED,
} from './cpBoomFabWrite.mjs';
import { boomItems, ITEMNO_PREFIX, STD_KEYS_NEW } from './cpBoomRules.mjs';
import { isOverSerialsCreateCap, SERIALS_MAX_UNITS } from './cpBoomFabSerialsCap.mjs';

// assertStdMap도 deps로 주입한다(실DB SELECT를 한다 — pool 스텁만으로는 부족, 테스트가 통째로 갈아
// 끼워 DB 무접촉을 유지할 수 있게 한다. cpBoomFabApi.test.mjs는 이 자리를 no-op으로 교체한다).
const DEFAULT_DEPS = {
  getPool,
  requireSession,
  sameOrigin,
  fetchUserPgmSecu,
  isWriteEnabled: isCpBoomWriteEnabled,
  withLock: withCpBoomLock,
  exec: execCpBoomChain,
  execSeq: execCpBoomChainSeq,
  execQuery: execQuerySp,
  openLedger,
  assertStdMap,
};

function withDefaults(deps) {
  return { ...DEFAULT_DEPS, ...(deps ?? {}) };
}

// ---------------------------------------------------------------------------
// GET 공통 helper — pages/api/bom-hub-mgmt/_shared.ts 관행의 로컬 재구현(위 헤더 주석 참조).
// ---------------------------------------------------------------------------
function assertGet(req, res) {
  if (req.method !== 'GET') {
    res.setHeader?.('Allow', 'GET');
    res.status(405).json({ ok: false, error: 'GET 만 허용합니다', code: 'METHOD' });
    return false;
  }
  return true;
}

function noStore(res) {
  res.setHeader?.('Cache-Control', 'no-store');
}

function sendError(res, e) {
  console.error('[cp-boom-fab]', e);
  return res.status(500).json({ ok: false, error: '조회 중 오류가 발생했습니다', code: 'DB_ERROR' });
}

function toInt(v) {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function firstOf(v) {
  return Array.isArray(v) ? v[0] : v;
}

// ---------------------------------------------------------------------------
// GET /api/cp-boom-fab/models — 붐 기종(대분류 2001, 접미 '-BOOM') + 선택적 승계원 템플릿 조회.
// ---------------------------------------------------------------------------
export async function handleModels(req, res, deps) {
  if (!assertGet(req, res)) return;
  noStore(res);
  const D = withDefaults(deps);
  try {
    const pool = await D.getPool();
    const modelsResult = await pool.request().query(
      `SELECT MinorSeq, RTRIM(MinorName) MinorName FROM _TDAUMinor
        WHERE CompanySeq=1 AND MajorSeq=2001 AND IsUse='1' AND MinorName LIKE '%-BOOM'
        ORDER BY MinorName`,
    );
    const models = modelsResult.recordset ?? [];

    const model = firstOf(req.query?.model);
    let template = null;
    if (model) {
      const tReq = pool.request();
      tReq.input('model', model);
      const tResult = await tReq.query(
        `SELECT TOP 1 ItemSeq, RTRIM(ItemNo) ItemNo FROM _TDAItem
          WHERE CompanySeq=1 AND ItemNo LIKE @model + '%[_]BOOM ASSY'
          ORDER BY ItemSeq DESC`,
      );
      template = tResult.recordset?.[0] ?? null;
    }
    return res.status(200).json({ ok: true, models, template });
  } catch (e) { return sendError(res, e); }
}

// ---------------------------------------------------------------------------
// GET /api/cp-boom-fab/sets?modelSeq= — 세트 헤더(Evdm_TPDProcItemAutoSetM) + 상세(⋈ _TDAItem ⋈ _TPDProcType).
// ⚠ AssetSeq 는 **_TDAItem(I)** 에서 읽는다 — Evdm_TPDProcItemAutoSetD 에는 AssetSeq 컬럼이 없다
//   (컬럼: CompanySeq,Seq,Serl,Sort,ItemSeq,ItemClassS,ProcTypeSeq,ProcRev,ProcRevName,BOMRev,…).
//   실사고 2026-09-05 canary: `D.AssetSeq` 로 적혀 있어 세트가 생기자마자 GET /sets 가 500
//   ("Invalid column name 'AssetSeq'") — 세트가 없을 땐 이 쿼리가 돌지 않아 리허설·리뷰 전부를 통과했다.
// ---------------------------------------------------------------------------
export async function handleSets(req, res, deps) {
  if (!assertGet(req, res)) return;
  noStore(res);
  const D = withDefaults(deps);
  try {
    const modelSeq = toInt(req.query?.modelSeq);
    if (!modelSeq) {
      return res.status(400).json({ ok: false, code: 'BAD_PARAM', error: 'modelSeq 필요(양의 정수)' });
    }
    const pool = await D.getPool();
    const mReq = pool.request();
    mReq.input('modelSeq', modelSeq);
    const mResult = await mReq.query(
      `SELECT Seq, FactUnit, ModelSeq FROM Evdm_TPDProcItemAutoSetM
        WHERE CompanySeq=1 AND FactUnit=2 AND ModelSeq=@modelSeq`,
    );
    const setM = mResult.recordset?.[0] ?? null;

    let rows = [];
    if (setM) {
      const dReq = pool.request();
      dReq.input('seq', setM.Seq);
      const dResult = await dReq.query(
        `SELECT D.Serl, D.Sort, D.ItemSeq, RTRIM(I.ItemNo) ItemNo, RTRIM(I.ItemName) ItemName,
                I.AssetSeq, D.ProcTypeSeq, RTRIM(P.ProcTypeName) ProcTypeName
           FROM Evdm_TPDProcItemAutoSetD D
           LEFT OUTER JOIN _TDAItem I ON I.CompanySeq = D.CompanySeq AND I.ItemSeq = D.ItemSeq
           LEFT OUTER JOIN _TPDProcType P ON P.CompanySeq = D.CompanySeq AND P.ProcTypeSeq = D.ProcTypeSeq
          WHERE D.CompanySeq = 1 AND D.Seq = @seq
          ORDER BY D.Sort`,
      );
      rows = dResult.recordset ?? [];
    }
    return res.status(200).json({ ok: true, setM, rows });
  } catch (e) { return sendError(res, e); }
}

// ---------------------------------------------------------------------------
// GET /api/cp-boom-fab/items?boomCode= — 이미 등록된 붐 품목(품번 접두 CPPOP-{boomCode}-) 조회.
// [2026-09-05 canary 실사고] "품목 등록됨" 판정이 화면 세션에만 있어(itemsResult) 새로고침하면
// 미등록으로 되돌아가고, 2단계가 잠긴 채 1단계 재등록은 SP 중복 거부로 막혔다. 세트는 GET /sets 로
// 복원되는데 품목만 복원 경로가 없었다(T2 리뷰 우려 ②). 이 GET 이 그 복원 경로다.
// 읽기 전용 SELECT · 접두 ITEMNO_PREFIX 로 스코프 고정 · boomCode 는 CODE_RE 와 동일 규칙으로 검증
// (`_`·`%`·`[` 가 들어올 수 없으므로 LIKE 와일드카드 주입 불가).
// ---------------------------------------------------------------------------
const BOOM_CODE_RE = /^[A-Za-z0-9][A-Za-z0-9\-]{0,38}[A-Za-z0-9]$/;

export async function handleItems(req, res, deps) {
  if (!assertGet(req, res)) return;
  noStore(res);
  const D = withDefaults(deps);
  try {
    const boomCode = firstOf(req.query?.boomCode);
    if (!isNonEmptyStr(boomCode) || !BOOM_CODE_RE.test(boomCode)) {
      return res.status(400).json({ ok: false, code: 'BAD_PARAM', error: 'boomCode 필요(붐 기종 코드 형식)' });
    }
    const pool = await D.getPool();
    const q = pool.request();
    q.input('prefix', `${ITEMNO_PREFIX}-${boomCode}-%`);
    q.input('boomCode', boomCode); // Sort 0 기준품목(제품)은 품번이 붐 기종코드 그대로다 — 접두 LIKE 에 안 걸린다
    const result = await q.query(
      `SELECT ItemSeq, RTRIM(ItemNo) ItemNo, RTRIM(ItemName) ItemName, AssetSeq
         FROM _TDAItem
        WHERE CompanySeq = 1 AND (ItemNo LIKE @prefix OR ItemNo = @boomCode)
        ORDER BY CASE WHEN ItemNo = @boomCode THEN 0 ELSE 1 END, ItemNo`,
    );
    const rows = result.recordset ?? [];
    return res.status(200).json({ ok: true, rows });
  } catch (e) { return sendError(res, e); }
}

// ---------------------------------------------------------------------------
// GET /api/cp-boom-fab/std-map — 표준 공정유형 6종(S01~S06)을 **이름으로 서버가 직접 해석**한다.
// [2026-09-05 사용자 지시] 이전에는 SetPanel 이 std 원장(jsonl)을 사람이 붙여넣어야 stdMap 이 생겼다 —
// 리허설 CLI 계보를 화면에 그대로 옮긴 것이라 운영자에게 친화적이지 않았다. 이름은 STD_NAMES_EXPECTED 로
// 고정돼 있으므로 _TPDProcType 에서 이름→ProcTypeSeq 를 읽으면 된다. 쓰기 계약은 그대로다:
// 클라이언트가 이 결과를 setCreate payload.stdMap 으로 보내고, 서버는 종전처럼 assertStdMap(이름 정합)을
// 다시 확인한다 — 이 GET 이 틀려도 쓰기 단계에서 걸린다.
// 이름이 0건/중복이면 409 STD_MISSING — 표준 6유형이 아직 등록되지 않았거나(§5.3 ①) 중복 등록된 상태다.
// ---------------------------------------------------------------------------
export async function handleStdMap(req, res, deps) {
  if (!assertGet(req, res)) return;
  noStore(res);
  const D = withDefaults(deps);
  try {
    const entries = Object.entries(STD_NAMES_EXPECTED); // [['S01','CPT-BOOM 제관'], ...]
    const pool = await D.getPool();
    const q = pool.request();
    entries.forEach(([key, name]) => q.input(`n_${key}`, name));
    const inList = entries.map(([key]) => `@n_${key}`).join(', ');
    const result = await q.query(
      `SELECT ProcTypeSeq, RTRIM(ProcTypeName) ProcTypeName
         FROM _TPDProcType
        WHERE CompanySeq = 1 AND ProcTypeName IN (${inList})`,
    );
    const rows = result.recordset ?? [];
    const byName = new Map();
    for (const r of rows) {
      const nm = String(r.ProcTypeName ?? '').trim();
      byName.set(nm, [...(byName.get(nm) ?? []), r.ProcTypeSeq]);
    }
    const stdMap = {}; const names = {}; const missing = []; const dup = [];
    for (const [key, name] of entries) {
      const seqs = byName.get(name) ?? [];
      if (seqs.length === 0) missing.push(`${key}(${name})`);
      else if (seqs.length > 1) dup.push(`${key}(${name}: ${seqs.join('/')})`);
      else { stdMap[key] = seqs[0]; names[key] = name; }
    }
    if (missing.length || dup.length) {
      return res.status(409).json({
        ok: false, code: 'STD_MISSING',
        error: `표준 공정유형 해석 실패 — 미등록 ${missing.length}건, 중복 ${dup.length}건`,
        missing, dup,
      });
    }
    return res.status(200).json({ ok: true, stdMap, names });
  } catch (e) { return sendError(res, e); }
}

// ---------------------------------------------------------------------------
// POST /api/cp-boom-fab/write — 6 action 단일 엔드포인트.
// ---------------------------------------------------------------------------

/** 화면(PgmSeq) 권한 대조 대상 — cpBoomFabWrite.CP_BOOM_FAB_PGM(items/set/serials)과 1:1. */
const PGM_FOR_ACTION = {
  items: CP_BOOM_FAB_PGM.items,
  rollbackItems: CP_BOOM_FAB_PGM.items,
  setCreate: CP_BOOM_FAB_PGM.set,
  setDelete: CP_BOOM_FAB_PGM.set,
  serials: CP_BOOM_FAB_PGM.serials,
  serialsDelete: CP_BOOM_FAB_PGM.serials,
};
const KNOWN_ACTIONS = new Set(Object.keys(PGM_FOR_ACTION));

/** execCpBoomChain(Seq) 반환 코드 → HTTP. GATE_OFF=403, BUSY/SP_REJECTED/EXISTS/NO_ROWS=409(재시도 가능한
 * 충돌류), 그 외 구조화 실패(BAD_TAG 계열/EMPTY_ROWS/TOO_MANY_ROWS/ITEMS_MISSING/STD_MISMATCH/NO_QUERY_ROWS/
 * OUT_OF_SCOPE 등)는 400. throw는 handleWrite의 catch가 500으로 매핑한다(이 함수 범위 밖).
 */
function statusFor(code) {
  if (code === 'GATE_OFF') return 403;
  if (code === 'BUSY' || code === 'SP_REJECTED' || code === 'EXISTS' || code === 'NO_ROWS') return 409;
  return 400;
}

function isPosInt(v) {
  return Number.isInteger(v) && v > 0;
}
function isNonEmptyStr(v) {
  return typeof v === 'string' && v.trim().length > 0;
}
/** itemSeqs: 1~max개, 전부 양의 정수. */
function validateItemSeqs(v, max) {
  if (!Array.isArray(v) || v.length === 0 || v.length > max) return null;
  if (!v.every((x) => Number.isInteger(x) && x > 0)) return null;
  return v;
}

// ---------------------------------------------------------------------------
// body 검증(400 BAD_PARAM, DB 무접촉) — action 별 검증기 맵(I-4: switch → 맵으로 분리).
// ---------------------------------------------------------------------------

function validateItemsPayload(payload) {
  const { boomCode, modelName, modelSeq } = payload ?? {};
  if (!isNonEmptyStr(boomCode) || !isNonEmptyStr(modelName)) {
    return { ok: false, message: 'boomCode/modelName 필요(문자열)' };
  }
  // [2026-09-05] 품목의 기종(_TDAItem.ModelSeq)은 상수가 아니라 선택한 붐 기종이다 — cpBoomRules
  // BOOM_INHERIT 주석 참조. 실쓰기 전 doItems 가 _TDAUMinor 정합(isBoomMasterMatch)까지 강제한다.
  if (!isPosInt(modelSeq)) return { ok: false, message: 'modelSeq(붐 기종 MinorSeq, 양의 정수) 필요' };
  let rows;
  try {
    rows = itemRowsFor(boomCode, modelName, modelSeq);
  } catch (e) {
    return { ok: false, message: e?.message ?? String(e) };
  }
  return { ok: true, value: { rows, boomCode, modelSeq } };
}

function validateRollbackItemsPayload(payload) {
  const itemSeqs = validateItemSeqs(payload?.itemSeqs, 500);
  if (!itemSeqs) return { ok: false, message: 'itemSeqs 1~500개(양의 정수) 필요' };
  return { ok: true, value: { itemSeqs } };
}

function validateSetCreatePayload(payload) {
  const { modelSeq, boomCode, modelName, stdMap } = payload ?? {};
  if (!isPosInt(modelSeq)) return { ok: false, message: 'modelSeq(양의 정수) 필요' };
  if (!isNonEmptyStr(boomCode) || !isNonEmptyStr(modelName)) {
    return { ok: false, message: 'boomCode/modelName 필요(문자열)' };
  }
  if (typeof stdMap !== 'object' || stdMap === null || Array.isArray(stdMap)) {
    return { ok: false, message: 'stdMap 필요(S01~S06 객체)' };
  }
  // STD_KEYS_NEW: cpBoomRules.SET_ORDER 에서 파생된 정본을 그대로 쓴다(리뷰 T5 I-3 — 독립 리터럴이면
  // SET_ORDER 가 바뀔 때 조용히 드리프트한다).
  for (const key of STD_KEYS_NEW) {
    if (!isPosInt(Number(stdMap[key]))) return { ok: false, message: `stdMap.${key}(양의 정수) 필요` };
  }
  // [P3 T3 리뷰 I-1] stdMap 키 화이트리스트 — cpBoomFabWrite.setDRows()가 [P3 T3 Step 1]에서
  // stdMap?.[stdKey]를 먼저 조회하도록 바뀌면서, S01~S06 외의 키('683'/'1843' 같은 SET_ORDER 재사용
  // 리터럴)를 payload 에 실으면 Evdm_TPDProcItemAutoSetD 의 해당 Sort ProcTypeSeq 가 그 값으로 저장되는
  // 경로가 열렸다 — 그런데 이 검증기는 STD_KEYS_NEW(S01~S06)만 보고 여분 키를 거부하지 않았다. 그 결과
  // 인증·권한·게이트를 모두 통과한 클라이언트가 운영에서도 하류 호기 라우팅을 좌우하는 ProcTypeSeq 를
  // 임의로 지정할 수 있었다(리뷰 실측). 여기서 S01~S06 외의 키를 원칙적으로 거부한다.
  // 리터럴 키(숫자 문자열, /^\d+$/ — SET_ORDER 재사용값 치환용, `.71` 리허설 전용 용도)는 isDevDb() 가
  // 참일 때만 예외로 허용한다 — ksXml.mjs 의 DEV_ONLY_SP_WHITELIST/assertWhitelisted 선례와 동일하게
  // "지금 붙어 있는 DB 가 실제로 개발(.71)인가"를 실측해 판정하므로, 운영 접속에서는 환경변수를 무엇으로
  // 세팅해도 열리지 않는다(isDevDb()는 process.env.DB_HOST/DB_SERVER 를 그대로 본다 — 별도 전용
  // 플래그를 두지 않는다, 리드 지시).
  const allowedStdKeys = new Set(STD_KEYS_NEW);
  const extraStdKeys = Object.keys(stdMap).filter((k) => !allowedStdKeys.has(k));
  if (extraStdKeys.length > 0) {
    const disallowed = extraStdKeys.filter((k) => !(isDevDb() && /^\d+$/.test(k)));
    if (disallowed.length > 0) {
      return { ok: false, message: `stdMap 에 허용되지 않은 키(S01~S06 외): ${disallowed.join(', ')}` };
    }
    for (const key of extraStdKeys) {
      if (!isPosInt(Number(stdMap[key]))) return { ok: false, message: `stdMap.${key}(양의 정수) 필요` };
    }
  }
  let items;
  try {
    // boomCode/modelName 형식(CODE_RE·접두 정합)·상한은 이 호출이 정본(cpBoomRules.mjs) — 여기서
    // 결과(8행, item_no 포함)를 그대로 재사용해 runWriteAction에서 다시 계산하지 않는다.
    items = boomItems(boomCode, modelName, modelSeq);
  } catch (e) {
    return { ok: false, message: e?.message ?? String(e) };
  }
  return { ok: true, value: { modelSeq, boomCode, modelName, stdMap, items } };
}

function validateSetDeletePayload(payload) {
  if (!isPosInt(payload?.seq)) return { ok: false, message: 'seq(양의 정수) 필요' };
  return { ok: true, value: { seq: payload.seq } };
}

// SerialsPanel.js(pages/cp-boom-fab)와 동일 규칙(4자리 숫자) — UI 상한과 서버 계약을 여기서 정렬한다.
const SERIAL_RE = /^\d{4}$/;

/** [P3 최종리뷰 I-1] 이전에는 "비어 있지 않은 문자열"만 봐서 형식·범위 순서·건수 어느 것도 검증하지
 * 않았다 — 그 값은 그대로 EVDM_SPDProcItemAutoCreateQuery_WEB 의 SerialNoF/SerialNoT 로 갔다. 세션 +
 * 화면 2003656 권한만 있으면 API 직접 호출로 서버 쓰기 상한(cpBoomFabWrite.mjs:334, 500행=62호기)까지
 * 통과했고, 그 결과는 웹 화면에서 되돌릴 수 없었다(삭제 상한 64건 초과 + 부분 선택 수단 없음 + 생성
 * 목록 GET 없음). UI 상한(1회 8호기, cpBoomFabSerialsCap.mjs)을 서버에서도 강제해 상한을 한 곳(64)으로
 * 수렴시킨다. */
function validateSerialsPayload(payload) {
  if (!isPosInt(payload?.seq)) return { ok: false, message: 'seq(양의 정수) 필요' };
  const { serialFrom, serialTo } = payload ?? {};
  if (!SERIAL_RE.test(serialFrom ?? '') || !SERIAL_RE.test(serialTo ?? '')) {
    return { ok: false, message: 'serialFrom/serialTo 는 4자리 숫자 문자열이어야 합니다(예: "0001")' };
  }
  if (Number(serialFrom) > Number(serialTo)) {
    return { ok: false, message: 'serialFrom 이 serialTo 보다 큽니다(범위 역전)' };
  }
  if (isOverSerialsCreateCap(serialFrom, serialTo)) {
    return { ok: false, message: `1회 등록 가능한 최대 호기 수(${SERIALS_MAX_UNITS})를 초과했습니다` };
  }
  return { ok: true, value: { seq: payload.seq, serialFrom, serialTo } };
}

function validateSerialsDeletePayload(payload) {
  const itemSeqs = validateItemSeqs(payload?.itemSeqs, 64);
  if (!itemSeqs) return { ok: false, message: 'itemSeqs 1~64개(양의 정수) 필요' };
  return { ok: true, value: { itemSeqs } };
}

const PAYLOAD_VALIDATORS = {
  items: validateItemsPayload,
  rollbackItems: validateRollbackItemsPayload,
  setCreate: validateSetCreatePayload,
  setDelete: validateSetDeletePayload,
  serials: validateSerialsPayload,
  serialsDelete: validateSerialsDeletePayload,
};

/** 트랜잭션 진입 전 body 검증(DB 무접촉) — action별 payload를 좁혀 runWriteAction이 쓸 형태로 만든다.
 * @returns {{ok:true, value:object}|{ok:false, message:string}}
 */
function validateWritePayload(action, payload) {
  const validator = PAYLOAD_VALIDATORS[action];
  if (!validator) return { ok: false, message: '알 수 없는 action' };
  return validator(payload);
}

/** 쓰기 성공/실패 시도 직전에 원장을 연다 — target='work'|'prod'(DB_HOST 로 판정), ident=서버/DB 실측 1회. */
async function openWriteLedger(D, pool) {
  const target = process.env.DB_HOST === '172.18.100.71' ? 'work' : 'prod';
  let ident = 'unknown';
  try {
    const identResult = await pool.request().query("SELECT @@SERVERNAME + '/' + DB_NAME() AS ident");
    ident = identResult.recordset?.[0]?.ident ?? ident;
  } catch { /* ident 조회 실패는 원장 자체를 막지 않는다(감사 흔적보다 저장 실패 보고가 우선) */ }
  return D.openLedger(undefined, target, ident);
}

/** ledger를 열어 opts에 실어 fn을 호출하고, 반환된 구조화 결과에 원장 기록 여부만 덧붙인다.
 * [P3 T1 F-6] 파일 경로는 서버 내부 정보라 클라이언트 응답에 노출하지 않는다(원장 자체는 그대로
 * 기록된다) — 필요하면 서버 로그에서 경로를 확인한다(cpw2-P2-final-review.md §F F-6). */
async function withLedger(D, pool, opts, fn) {
  const ledgerHandle = await openWriteLedger(D, pool);
  console.log(`[cp-boom-fab] ledger: ${ledgerHandle.path}`);
  const result = await fn({ ...opts, ledger: ledgerHandle });
  if (result && typeof result === 'object') {
    return { ...result, ledger: true };
  }
  return result;
}

/** tx 전 거부(STD_MISMATCH/EXISTS/ITEMS_MISSING/NO_QUERY_ROWS/OUT_OF_SCOPE)를 원장에 남긴다(리뷰 T5
 * Note② — 이전엔 withLedger 이전에 반환돼 감사 흔적이 전혀 없었다). 호출 시점에 원장을 연다 — 선행 pool
 * 조회(existsCheck·품목조회·스코프조회 등)가 끝난 뒤에야 target/ident 뿐 아니라 거부 사유(code/message/rows)가
 * 확정되므로, 그 전에 열면 "무엇을 왜 거부했는지" 모르는 채로 원장 파일부터 만들게 된다(T5 재리뷰 N-12).
 * @param {object} D
 * @param {import('mssql').ConnectionPool} pool
 * @param {string} action
 * @param {{ok:false, code:string, message:string, rows?:any[]}} result
 */
async function rejectWithLedger(D, pool, action, result) {
  const ledgerHandle = await openWriteLedger(D, pool);
  console.log(`[cp-boom-fab] ledger: ${ledgerHandle.path}`);
  ledgerHandle.note({ stage: action, code: result.code, detail: result.message, rows: result.rows });
  return { ...result, ledger: true };
}

// ---------------------------------------------------------------------------
// rollbackItems·serialsDelete 공통 스코프 가드(리뷰 T5 I-1, 리드 결정 — 채택).
// ---------------------------------------------------------------------------

/**
 * ItemNo가 이 화면의 쓰기 대상 스코프(CPPOP 접두) 안에 있는지 판정한다. serialsDelete는 SP 자체도
 * '#' 없는 품번을 거부하지만(EVDM_SPDProcItemAutoCreateDelete_WEB DDL §I2 "CHARINDEX('#',ItemNo)=0
 * 이면 전행 거부"), 라우트에서 먼저 CPPOP 접두까지 확인해 도달 전에 400을 낸다.
 * @param {string} itemNo
 * @param {'rollbackItems'|'serialsDelete'} action
 */
// Sort 0 기준품목(제품)은 품번이 붐 기종코드 그대로('CP56CXN-BOOM', CPPOP- 접두 없음)이고, 그 호기는
// '{기종코드}#호기'('CP56CXN-BOOM#0001')다 — 둘 다 CPPOP 접두 스코프에 안 걸리므로 별도 허용한다
// (2026-09-05 사용자 결정, _TDAItem 1049379 실등록으로 확정). 완제품 기종 'CP56CXN' 자체는 여전히 스코프 밖.
const BOOM_BASE_RE = /^[A-Za-z0-9][A-Za-z0-9\-]*-BOOM(#[^\s]*)?$/;

function isInCpBoomScope(itemNo, action) {
  if (typeof itemNo !== 'string') return false;
  const inScope = itemNo.startsWith(`${ITEMNO_PREFIX}-`) || BOOM_BASE_RE.test(itemNo);
  if (!inScope) return false;
  if (action === 'serialsDelete' && !itemNo.includes('#')) return false;
  return true;
}

/** 거부 메시지용 목록 절단 — 선두 5건 + "외 n건"(T5 재리뷰 N-13). itemSeqs는 최대 500개까지 허용되므로
 * 절단 없이 그대로 문구에 실으면 요청 1회당 최대 500개 실제 ItemNo를 돌려주는 열거 통로가 된다. rows
 * 필드(전체 목록)는 그대로 유지한다 — 절단은 표시 문구에만 적용, 원장·클라이언트 판정 로직은 영향 없음. */
function truncateList(items, formatFn, max = 5) {
  const shown = items.slice(0, max).map(formatFn).join(', ');
  const rest = items.length - max;
  return rest > 0 ? `${shown} 외 ${rest}건` : shown;
}

/**
 * rollbackItems·serialsDelete 공통 스코프 가드 — 체인 실행 직전 실테이블 SELECT 1회로 ① 부재 ItemSeq
 * ② CPPOP 스코프 밖 ItemNo 를 걸러 400 으로 거부한다.
 * `_SDAItemUploadCheck_WEB`이 경유하는 `_SCOMCodeDeleteCheck`(참조 보유 품목 거부)는 남아 있는 방어선이지만
 * 그 분기는 전부 'A'/'U' 대상이라 'D' 전용 추가 검증이 없다 — 아직 참조가 없는(막 등록된 타 팀) 품목은
 * 통과해 12테이블 DELETE(_SDAItemUploadSave_WEB)에 그대로 도달한다. 이 가드가 그 틈을 메운다(cpw2-task-5-review.md I-1).
 * @param {import('mssql').ConnectionPool} pool
 * @param {number[]} itemSeqs
 * @param {'rollbackItems'|'serialsDelete'} action
 * @returns {Promise<{ok:true}|{ok:false, code:'ITEMS_MISSING'|'OUT_OF_SCOPE', message:string, rows:number[]}>}
 */
async function assertCpBoomScope(pool, itemSeqs, action) {
  const req = pool.request();
  const placeholders = itemSeqs.map((seq, i) => {
    req.input(`s${i}`, seq);
    return `@s${i}`;
  });
  const result = await req.query(
    `SELECT ItemSeq, RTRIM(ItemNo) ItemNo FROM _TDAItem WHERE CompanySeq=1 AND ItemSeq IN (${placeholders.join(',')})`,
  );
  const found = new Map((result.recordset ?? []).map((r) => [r.ItemSeq, r.ItemNo]));

  const missing = itemSeqs.filter((seq) => !found.has(seq));
  if (missing.length > 0) {
    return {
      ok: false,
      code: 'ITEMS_MISSING',
      message: `품목이 존재하지 않습니다: ${truncateList(missing, (seq) => String(seq))}`,
      rows: missing,
    };
  }

  const outOfScope = itemSeqs.filter((seq) => !isInCpBoomScope(found.get(seq), action));
  if (outOfScope.length > 0) {
    return {
      ok: false,
      code: 'OUT_OF_SCOPE',
      message: `CP 붐 제관 스코프(품번 접두 ${ITEMNO_PREFIX}-)를 벗어난 품목입니다: ${truncateList(outOfScope, (seq) => `${seq}(${found.get(seq)})`)}`,
      rows: outOfScope,
    };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// action 별 실행부 — runWriteAction(I-4: switch → 함수 6개로 분리, 동작 불변).
// ---------------------------------------------------------------------------

async function doItems(D, pool, value, userSeq, opts) {
  // [2026-09-05] setCreate 와 동일한 기종 정합 강제. 품목의 ModelSeq 는 Check SP 가
  // LEFT(UMItemClassS,4)='2001' 만 보므로(=기종 대분류) 다른 기종의 MinorSeq 도 통과한다 —
  // 서버가 boomCode 의 활성 '-BOOM' 마스터인지 확인하지 않으면 조용히 잘못 태깅된다.
  if (!(await isBoomMasterMatch(pool, value.modelSeq, value.boomCode))) {
    return rejectWithLedger(D, pool, 'items', {
      ok: false,
      code: 'MODEL_MISMATCH',
      message: `modelSeq(${value.modelSeq})가 붐 기종 '${value.boomCode}'의 활성 마스터가 아닙니다`,
    });
  }
  return withLedger(D, pool, opts, (o) => D.exec(pool, 'items', value.rows, userSeq, o));
}

async function doRollbackItems(D, pool, value, userSeq, opts) {
  const scope = await assertCpBoomScope(pool, value.itemSeqs, 'rollbackItems');
  if (!scope.ok) return rejectWithLedger(D, pool, 'rollbackItems', scope);
  const rows = value.itemSeqs.map((seq) => ({ WorkingTag: 'D', Status: 0, ItemSeq: seq }));
  return withLedger(D, pool, opts, (o) => D.exec(pool, 'items', rows, userSeq, o));
}

/**
 * [P3 최종리뷰 I-2] modelSeq 가 이번 boomCode 의 활성 '-BOOM' 마스터(_TDAUMinor MajorSeq=2001)를
 * 가리키는지 서버에서 강제한다 — 결재서 §5.4 는 이 정합을 "확정된 계약"으로 서술했으나, 지금까지는
 * validateSetCreatePayload 가 isPosInt(modelSeq) 만 보고 doSetCreate 도 _TDAUMinor 를 조회하지 않아
 * 어느 계층도 강제하지 않았다(리뷰 실측: 완제품 기종 MinorSeq도 그대로 통과 — 회차16~18). handleModels
 * 가 이미 쓰는 조건(MajorSeq=2001, IsUse='1', '-BOOM' 접미)을 재사용해 boomCode 와 정확일치까지 본다.
 * @param {import('mssql').ConnectionPool} pool
 * @param {number} modelSeq
 * @param {string} boomCode
 * @returns {Promise<boolean>}
 */
async function isBoomMasterMatch(pool, modelSeq, boomCode) {
  const req = pool.request();
  req.input('m', modelSeq);
  req.input('name', boomCode);
  const result = await req.query(
    "SELECT 1 FROM _TDAUMinor WHERE CompanySeq=1 AND MajorSeq=2001 AND MinorSeq=@m AND MinorName=@name AND IsUse='1'",
  );
  return (result.recordset ?? []).length > 0;
}

async function doSetCreate(D, pool, value, userSeq, opts) {
  const { modelSeq, boomCode, stdMap, items } = value;
  // 실쓰기(assertStdMap·EXISTS 조회 등) 시작 전 — 잘못된 modelSeq 가 체인 중간까지 진행되지 않게 최우선 검사.
  if (!(await isBoomMasterMatch(pool, modelSeq, boomCode))) {
    return rejectWithLedger(D, pool, 'setCreate', {
      ok: false,
      code: 'MODEL_MISMATCH',
      message: `modelSeq(${modelSeq})가 boomCode(${boomCode})의 활성 '-BOOM' 마스터(_TDAUMinor)를 가리키지 않습니다`,
    });
  }
  try {
    await D.assertStdMap(pool, stdMap);
  } catch (e) {
    return rejectWithLedger(D, pool, 'setCreate', { ok: false, code: 'STD_MISMATCH', message: e?.message ?? String(e) });
  }
  const existsReq = pool.request();
  existsReq.input('m', modelSeq);
  const existsResult = await existsReq.query(
    'SELECT Seq FROM Evdm_TPDProcItemAutoSetM WHERE CompanySeq=1 AND FactUnit=2 AND ModelSeq=@m',
  );
  if ((existsResult.recordset ?? []).length > 0) {
    return rejectWithLedger(D, pool, 'setCreate', { ok: false, code: 'EXISTS', message: '이미 등록된 세트가 있습니다(ModelSeq 중복)' });
  }
  const itemsBySort = {};
  const missing = [];
  for (const it of items) {
    const iReq = pool.request();
    iReq.input('no', it.item_no);
    // eslint-disable-next-line no-await-in-loop -- 8건 고정, 순차 조회로 충분(병렬화 불필요)
    const iResult = await iReq.query('SELECT TOP 1 ItemSeq FROM _TDAItem WHERE CompanySeq=1 AND ItemNo=@no');
    const found = iResult.recordset?.[0];
    if (!found) missing.push(it.item_no);
    else itemsBySort[it.sort] = { ItemSeq: found.ItemSeq };
  }
  if (missing.length > 0) {
    return rejectWithLedger(D, pool, 'setCreate', {
      ok: false, code: 'ITEMS_MISSING', message: `품목이 등록되지 않았습니다: ${missing.join(', ')}`, rows: missing,
    });
  }
  const steps = [
    { action: 'setM', rows: [setMRow(modelSeq)] },
    { action: 'setD', rowsFn: (prev) => setDRows(prev[0].Seq, modelSeq, itemsBySort, stdMap) },
  ];
  return withLedger(D, pool, opts, (o) => D.execSeq(pool, steps, userSeq, o));
}

/**
 * setDelete 스코프 가드(T5 재리뷰 I-5, 리드 결정 — 채택) — 이 화면의 조회(`handleSets`)·생성(`doSetCreate`
 * 선점검사·`setMRow`)은 전부 `FactUnit=2`로 좁히는데 삭제만 좁히지 않았다. `Evdm_TPDProcItemAutoSetM/D`는
 * CP 붐 전용 테이블이 아니라 기종별 공정품목 자동생성 세트 공용 테이블이라, 좁히지 않으면 타 FactUnit/타
 * 프로젝트 세트 행도 seq 하나로 삭제 도달 범위 안에 들어온다. I-1(rollbackItems/serialsDelete)과 동일한
 * "임의 키 → 범위 없는 DELETE" 결함 클래스를 대칭으로 닫는다.
 */
async function doSetDelete(D, pool, value, userSeq, opts) {
  const { seq } = value;
  const headerReq = pool.request();
  headerReq.input('seq', seq);
  const headerResult = await headerReq.query(
    'SELECT Seq FROM Evdm_TPDProcItemAutoSetM WHERE CompanySeq=1 AND FactUnit=2 AND Seq=@seq',
  );
  if ((headerResult.recordset ?? []).length === 0) {
    return rejectWithLedger(D, pool, 'setDelete', {
      ok: false, code: 'OUT_OF_SCOPE', message: '해당 세트를 찾을 수 없거나 CP 붐 제관 스코프(FactUnit=2)가 아닙니다',
    });
  }
  const dReq = pool.request();
  dReq.input('seq', seq);
  const dResult = await dReq.query('SELECT Serl FROM Evdm_TPDProcItemAutoSetD WHERE CompanySeq=1 AND Seq=@seq');
  const dRows = dResult.recordset ?? [];
  if (dRows.length === 0) {
    return rejectWithLedger(D, pool, 'setDelete', { ok: false, code: 'NO_ROWS', message: '삭제할 세트 상세가 없습니다' });
  }
  const steps = [
    { action: 'setD', rows: dRows.map((r) => ({ WorkingTag: 'D', Status: 0, Seq: seq, Serl: r.Serl })) },
    { action: 'setM', rows: [{ WorkingTag: 'D', Status: 0, Seq: seq }] },
  ];
  return withLedger(D, pool, opts, (o) => D.execSeq(pool, steps, userSeq, o));
}

async function doSerials(D, pool, value, userSeq, opts) {
  const { seq, serialFrom, serialTo } = value;
  const queryRows = await D.execQuery(
    pool,
    'EVDM_SPDProcItemAutoCreateQuery_WEB',
    { Seq: seq, SerialNoF: serialFrom, SerialNoT: serialTo },
    { userSeq, companySeq: 1 },
  );
  if (!Array.isArray(queryRows) || queryRows.length === 0) {
    return rejectWithLedger(D, pool, 'serials', { ok: false, code: 'NO_QUERY_ROWS', message: '생성할 호기가 없습니다(조회 0행)' });
  }
  const rows = serialRowsFromQuery(queryRows);
  return withLedger(D, pool, opts, (o) => D.exec(pool, 'serials', rows, userSeq, o));
}

async function doSerialsDelete(D, pool, value, userSeq, opts) {
  const scope = await assertCpBoomScope(pool, value.itemSeqs, 'serialsDelete');
  if (!scope.ok) return rejectWithLedger(D, pool, 'serialsDelete', scope);
  const rows = serialDeleteRows(value.itemSeqs);
  return withLedger(D, pool, opts, (o) => D.exec(pool, 'serialsDelete', rows, userSeq, o));
}

const WRITE_ACTIONS = {
  items: doItems,
  rollbackItems: doRollbackItems,
  setCreate: doSetCreate,
  setDelete: doSetDelete,
  serials: doSerials,
  serialsDelete: doSerialsDelete,
};

/** body 검증을 통과한 값(value)으로 실제 DB 조회·실행기 호출까지 수행한다(pool 접촉 지점) — action 별
 * 로직은 doItems/doRollbackItems/doSetCreate/doSetDelete/doSerials/doSerialsDelete 로 분리했다(I-4). */
async function runWriteAction(D, pool, action, value, userSeq, opts) {
  const fn = WRITE_ACTIONS[action];
  if (!fn) {
    // validateWritePayload/KNOWN_ACTIONS가 이미 걸러 도달 불가 — fail-loud로 남겨 둔다.
    throw new Error(`runWriteAction: 알 수 없는 action(검증 우회 의심): ${action}`);
  }
  return fn(D, pool, value, userSeq, opts);
}

// ---------------------------------------------------------------------------
// handleWrite — 가드 체인(I-4: guardWrite로 추출해 handleWrite ≤50줄 유지, 동작·순서 불변).
// ---------------------------------------------------------------------------

/**
 * 가드 순서(정본, 팀 확정): POST(405) → sameOrigin(403 ORIGIN) → isCpBoomWriteEnabled(403 GATE_OFF)
 * → requireSession(401 NO_SESSION) → body 검증(400 BAD_PARAM, DB 무접촉)
 * → fetchUserPgmSecu(1,userSeq).get(PGM)==='1'(403 NO_PGM_PERM/'2'→READONLY) → withCpBoomLock(409 BUSY).
 * dryRun도 게이트 ON이 필요하다(Check가 채번하므로) — 위 순서를 그대로 타면 자동으로 충족된다.
 * 실패 시 res에 직접 응답을 쓰고 null을 반환한다. 통과 시 runWriteAction에 필요한 값을 반환한다.
 * @returns {Promise<null|{action:string, value:object, dryRun:boolean, userSeq:number}>}
 */
async function guardWrite(D, req, res) {
  if (req.method !== 'POST') {
    res.setHeader?.('Allow', 'POST');
    res.status(405).json({ ok: false, code: 'METHOD', error: 'POST 만 허용합니다' });
    return null;
  }
  if (!D.sameOrigin(req)) {
    res.status(403).json({ ok: false, code: 'ORIGIN', error: '동일 출처 아님' });
    return null;
  }
  if (!D.isWriteEnabled()) {
    res.status(403).json({ ok: false, code: 'GATE_OFF', error: '쓰기 경로가 비활성화되어 있습니다 (CP_BOOM_FAB_WRITE_ENABLED).' });
    return null;
  }
  const sess = D.requireSession(req);
  if (!sess) {
    res.status(401).json({ ok: false, code: 'NO_SESSION', error: '로그인이 필요합니다' });
    return null;
  }

  const action = String(req.body?.action ?? '');
  if (!KNOWN_ACTIONS.has(action)) {
    res.status(400).json({ ok: false, code: 'BAD_PARAM', error: '알 수 없는 action' });
    return null;
  }
  const rawPayload = req.body?.payload;
  const payload = (typeof rawPayload === 'object' && rawPayload !== null && !Array.isArray(rawPayload)) ? rawPayload : {};
  const dryRun = req.body?.dryRun === true;

  const validated = validateWritePayload(action, payload);
  if (!validated.ok) {
    res.status(400).json({ ok: false, code: 'BAD_PARAM', error: validated.message });
    return null;
  }

  const secuMap = await D.fetchUserPgmSecu(1, sess.userSeq);
  const secu = secuMap.get(PGM_FOR_ACTION[action]);
  if (secu !== '1') {
    res.status(403).json({
      ok: false,
      code: secu === '2' ? 'READONLY' : 'NO_PGM_PERM',
      error: 'CP 붐 제관 쓰기 권한이 없습니다',
    });
    return null;
  }

  return { action, value: validated.value, dryRun, userSeq: sess.userSeq };
}

export async function handleWrite(req, res, deps) {
  const D = withDefaults(deps);
  const authorized = await guardWrite(D, req, res);
  if (!authorized) return;
  const { action, value, dryRun, userSeq } = authorized;

  try {
    const r = await D.withLock(async () => {
      const pool = await D.getPool();
      return runWriteAction(D, pool, action, value, userSeq, { dryRun });
    });
    if (!r.ok) return res.status(statusFor(r.code)).json(r);
    return res.status(200).json(r);
  } catch (e) {
    console.error('[cp-boom-fab/write]', e);
    const rollbackFailed = !!e?.rollbackFailed;
    return res.status(500).json({
      ok: false,
      code: rollbackFailed ? 'ROLLBACK_FAILED' : 'DB_ERROR',
      error: rollbackFailed ? '저장 실패 — 데이터 확인 필요' : '저장 실패',
    });
  }
}
