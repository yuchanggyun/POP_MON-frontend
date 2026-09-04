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
import { execQuerySp } from './ksXml.mjs';
import { openLedger } from './cpBoomFabLedger.mjs';
import {
  CP_BOOM_FAB_PGM, isCpBoomWriteEnabled, withCpBoomLock,
  execCpBoomChain, execCpBoomChainSeq,
  itemRowsFor, setMRow, setDRows, serialRowsFromQuery, serialDeleteRows,
  assertStdMap,
} from './cpBoomFabWrite.mjs';
import { boomItems } from './cpBoomRules.mjs';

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
                D.AssetSeq, D.ProcTypeSeq, RTRIM(P.ProcTypeName) ProcTypeName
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
 * 충돌류), 그 외 구조화 실패(BAD_TAG 계열/EMPTY_ROWS/TOO_MANY_ROWS/ITEMS_MISSING/STD_MISMATCH/NO_QUERY_ROWS 등)는
 * 400. throw는 handleWrite의 catch가 500으로 매핑한다(이 함수 범위 밖).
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

const STD_KEYS = ['S01', 'S02', 'S03', 'S04', 'S05', 'S06'];

/** 트랜잭션 진입 전 body 검증(DB 무접촉) — action별 payload를 좁혀 runWriteAction이 쓸 형태로 만든다.
 * @returns {{ok:true, value:object}|{ok:false, message:string}}
 */
function validateWritePayload(action, payload) {
  switch (action) {
    case 'items': {
      const { boomCode, modelName } = payload ?? {};
      if (!isNonEmptyStr(boomCode) || !isNonEmptyStr(modelName)) {
        return { ok: false, message: 'boomCode/modelName 필요(문자열)' };
      }
      let rows;
      try {
        rows = itemRowsFor(boomCode, modelName);
      } catch (e) {
        return { ok: false, message: e?.message ?? String(e) };
      }
      return { ok: true, value: { rows } };
    }
    case 'rollbackItems': {
      const itemSeqs = validateItemSeqs(payload?.itemSeqs, 500);
      if (!itemSeqs) return { ok: false, message: 'itemSeqs 1~500개(양의 정수) 필요' };
      return { ok: true, value: { itemSeqs } };
    }
    case 'setCreate': {
      const { modelSeq, boomCode, modelName, stdMap } = payload ?? {};
      if (!isPosInt(modelSeq)) return { ok: false, message: 'modelSeq(양의 정수) 필요' };
      if (!isNonEmptyStr(boomCode) || !isNonEmptyStr(modelName)) {
        return { ok: false, message: 'boomCode/modelName 필요(문자열)' };
      }
      if (typeof stdMap !== 'object' || stdMap === null || Array.isArray(stdMap)) {
        return { ok: false, message: 'stdMap 필요(S01~S06 객체)' };
      }
      for (const key of STD_KEYS) {
        if (!isPosInt(Number(stdMap[key]))) return { ok: false, message: `stdMap.${key}(양의 정수) 필요` };
      }
      let items;
      try {
        // boomCode/modelName 형식(CODE_RE·접두 정합)·상한은 이 호출이 정본(cpBoomRules.mjs) — 여기서
        // 결과(8행, item_no 포함)를 그대로 재사용해 runWriteAction에서 다시 계산하지 않는다.
        items = boomItems(boomCode, modelName);
      } catch (e) {
        return { ok: false, message: e?.message ?? String(e) };
      }
      return { ok: true, value: { modelSeq, boomCode, modelName, stdMap, items } };
    }
    case 'setDelete': {
      if (!isPosInt(payload?.seq)) return { ok: false, message: 'seq(양의 정수) 필요' };
      return { ok: true, value: { seq: payload.seq } };
    }
    case 'serials': {
      if (!isPosInt(payload?.seq)) return { ok: false, message: 'seq(양의 정수) 필요' };
      if (!isNonEmptyStr(payload?.serialFrom) || !isNonEmptyStr(payload?.serialTo)) {
        return { ok: false, message: 'serialFrom/serialTo 필요(문자열)' };
      }
      return { ok: true, value: { seq: payload.seq, serialFrom: payload.serialFrom, serialTo: payload.serialTo } };
    }
    case 'serialsDelete': {
      const itemSeqs = validateItemSeqs(payload?.itemSeqs, 64);
      if (!itemSeqs) return { ok: false, message: 'itemSeqs 1~64개(양의 정수) 필요' };
      return { ok: true, value: { itemSeqs } };
    }
    default:
      return { ok: false, message: '알 수 없는 action' };
  }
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

/** ledger를 열어 opts에 실어 fn을 호출하고, 반환된 구조화 결과에 ledger 파일 경로를 덧붙인다. */
async function withLedger(D, pool, opts, fn) {
  const ledgerHandle = await openWriteLedger(D, pool);
  const result = await fn({ ...opts, ledger: ledgerHandle });
  if (result && typeof result === 'object') {
    return { ...result, ledger: ledgerHandle.path };
  }
  return result;
}

/** body 검증을 통과한 값(value)으로 실제 DB 조회·실행기 호출까지 수행한다(pool 접촉 지점). */
async function runWriteAction(D, pool, action, value, userSeq, opts) {
  switch (action) {
    case 'items':
      return withLedger(D, pool, opts, (o) => D.exec(pool, 'items', value.rows, userSeq, o));

    case 'rollbackItems': {
      const rows = value.itemSeqs.map((seq) => ({ WorkingTag: 'D', Status: 0, ItemSeq: seq }));
      return withLedger(D, pool, opts, (o) => D.exec(pool, 'items', rows, userSeq, o));
    }

    case 'setCreate': {
      const { modelSeq, stdMap, items } = value;
      try {
        await D.assertStdMap(pool, stdMap);
      } catch (e) {
        return { ok: false, code: 'STD_MISMATCH', message: e?.message ?? String(e) };
      }
      const existsReq = pool.request();
      existsReq.input('m', modelSeq);
      const existsResult = await existsReq.query(
        'SELECT Seq FROM Evdm_TPDProcItemAutoSetM WHERE CompanySeq=1 AND FactUnit=2 AND ModelSeq=@m',
      );
      if ((existsResult.recordset ?? []).length > 0) {
        return { ok: false, code: 'EXISTS', message: '이미 등록된 세트가 있습니다(ModelSeq 중복)' };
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
        return { ok: false, code: 'ITEMS_MISSING', message: `품목이 등록되지 않았습니다: ${missing.join(', ')}`, rows: missing };
      }
      const steps = [
        { action: 'setM', rows: [setMRow(modelSeq)] },
        { action: 'setD', rowsFn: (prev) => setDRows(prev[0].Seq, modelSeq, itemsBySort, stdMap) },
      ];
      return withLedger(D, pool, opts, (o) => D.execSeq(pool, steps, userSeq, o));
    }

    case 'setDelete': {
      const { seq } = value;
      const dReq = pool.request();
      dReq.input('seq', seq);
      const dResult = await dReq.query('SELECT Serl FROM Evdm_TPDProcItemAutoSetD WHERE CompanySeq=1 AND Seq=@seq');
      const dRows = dResult.recordset ?? [];
      if (dRows.length === 0) {
        return { ok: false, code: 'NO_ROWS', message: '삭제할 세트 상세가 없습니다' };
      }
      const steps = [
        { action: 'setD', rows: dRows.map((r) => ({ WorkingTag: 'D', Status: 0, Seq: seq, Serl: r.Serl })) },
        { action: 'setM', rows: [{ WorkingTag: 'D', Status: 0, Seq: seq }] },
      ];
      return withLedger(D, pool, opts, (o) => D.execSeq(pool, steps, userSeq, o));
    }

    case 'serials': {
      const { seq, serialFrom, serialTo } = value;
      const queryRows = await D.execQuery(
        pool,
        'EVDM_SPDProcItemAutoCreateQuery_WEB',
        { Seq: seq, SerialNoF: serialFrom, SerialNoT: serialTo },
        { userSeq, companySeq: 1 },
      );
      if (!Array.isArray(queryRows) || queryRows.length === 0) {
        return { ok: false, code: 'NO_QUERY_ROWS', message: '생성할 호기가 없습니다(조회 0행)' };
      }
      const rows = serialRowsFromQuery(queryRows);
      return withLedger(D, pool, opts, (o) => D.exec(pool, 'serials', rows, userSeq, o));
    }

    case 'serialsDelete': {
      const rows = serialDeleteRows(value.itemSeqs);
      return withLedger(D, pool, opts, (o) => D.exec(pool, 'serialsDelete', rows, userSeq, o));
    }

    default:
      // validateWritePayload/KNOWN_ACTIONS가 이미 걸러 도달 불가 — fail-loud로 남겨 둔다.
      throw new Error(`runWriteAction: 알 수 없는 action(검증 우회 의심): ${action}`);
  }
}

/**
 * 가드 순서(정본, 팀 확정): POST(405) → sameOrigin(403 ORIGIN) → isCpBoomWriteEnabled(403 GATE_OFF)
 * → requireSession(401 NO_SESSION) → body 검증(400 BAD_PARAM, DB 무접촉)
 * → fetchUserPgmSecu(1,userSeq).get(PGM)==='1'(403 NO_PGM_PERM/'2'→READONLY) → withCpBoomLock(409 BUSY).
 * dryRun도 게이트 ON이 필요하다(Check가 채번하므로) — 위 순서를 그대로 타면 자동으로 충족된다.
 */
export async function handleWrite(req, res, deps) {
  const D = withDefaults(deps);

  if (req.method !== 'POST') {
    res.setHeader?.('Allow', 'POST');
    return res.status(405).json({ ok: false, code: 'METHOD', error: 'POST 만 허용합니다' });
  }
  if (!D.sameOrigin(req)) {
    return res.status(403).json({ ok: false, code: 'ORIGIN', error: '동일 출처 아님' });
  }
  if (!D.isWriteEnabled()) {
    return res.status(403).json({ ok: false, code: 'GATE_OFF', error: '쓰기 경로가 비활성화되어 있습니다 (CP_BOOM_FAB_WRITE_ENABLED).' });
  }
  const sess = D.requireSession(req);
  if (!sess) {
    return res.status(401).json({ ok: false, code: 'NO_SESSION', error: '로그인이 필요합니다' });
  }

  const action = String(req.body?.action ?? '');
  if (!KNOWN_ACTIONS.has(action)) {
    return res.status(400).json({ ok: false, code: 'BAD_PARAM', error: '알 수 없는 action' });
  }
  const rawPayload = req.body?.payload;
  const payload = (typeof rawPayload === 'object' && rawPayload !== null && !Array.isArray(rawPayload)) ? rawPayload : {};
  const dryRun = req.body?.dryRun === true;

  const validated = validateWritePayload(action, payload);
  if (!validated.ok) {
    return res.status(400).json({ ok: false, code: 'BAD_PARAM', error: validated.message });
  }

  const secuMap = await D.fetchUserPgmSecu(1, sess.userSeq);
  const secu = secuMap.get(PGM_FOR_ACTION[action]);
  if (secu !== '1') {
    return res.status(403).json({
      ok: false,
      code: secu === '2' ? 'READONLY' : 'NO_PGM_PERM',
      error: 'CP 붐 제관 쓰기 권한이 없습니다',
    });
  }

  try {
    const r = await D.withLock(async () => {
      const pool = await D.getPool();
      return runWriteAction(D, pool, action, validated.value, sess.userSeq, { dryRun });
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
