// frontend/lib/cpBoomFabWrite.mjs — CP 붐 제관 웹 P2 Task 4: 쓰기 실행기 + 원장 배선.
// 요구사항 정본: .superpowers/sdd/cpw2-task-4-brief.md
// 실행기 구조 선례(그대로 복제·차이만 명시): bomHubMgmtWrite.mjs execMgmtChain(:334-).
//   차이 1 — 낙관적 락 없음(세트 U는 P3 도입 예정, YAGNI로 lock 필드 생략).
//   차이 2 — opts.dryRun 은 전 스텝 성공 후 항상 tx.rollback()(커밋 안 함) — 라우트/리허설 양쪽에서 전달 가능.
//   차이 3 — setD 체인은 rows의 WorkingTag가 한 종류여야 한다(혼합 → BAD_TAG, 봉투 분리 강제).
//   차이 4 — serials 체인 실행 전 serialRowsFromQuery로 공통헤더를 얹는 것은 호출자(라우트/리허설) 책임 —
//            이 실행기는 Sort/ItemNo/ProcTypeSeq/WorkingTag 존재까지 검증하지 않는다(체인 공통 게이트만).
//   차이 5 — 성공 커밋 시 opts.ledger?.record(action, lastRows). 실패·dryRun은 opts.ledger?.note({stage,dryRun,code,...}).
// 체인/SP 좌표(9종 _WEB 사본 + Query_WEB 조회 1종): docs/cp-boom-fab-template-2026/ddl/*.sql,
//   ksystem_cli/tools/cp_boom_register/web_sp/spec.py COPIES/CUSTOM. 세트D UMItemClassS=붐 기종 MinorSeq
//   (품목 소분류 20013950 아님 — cpw2 T1 리뷰 정정, autoset_replace.py:99 set_rows_for와 동일 계약).
import { sql } from './db.mjs';
import { buildWriteEnvelope, hasErrorRows, firstErrorMessage, recordsToRows } from './ksXmlWrite.mjs';
import { boomItems, SET_ORDER } from './cpBoomRules.mjs';

/** 화면(PgmSeq) 3종 — 체인 정의에서 참조되는 상수를 여기 한 곳에 모은다(브리프 §Interfaces). */
export const CP_BOOM_FAB_PGM = Object.freeze({ items: 5921, set: 2003654, serials: 2003656 });

/** 중첩 객체/배열까지 재귀 동결(체인 정의는 모듈 로드 후 절대 변형되면 안 되는 계약 상수). bomHubMgmtWrite.mjs 동형. */
function deepFreeze(obj) {
  for (const v of Object.values(obj)) {
    if (v && typeof v === 'object' && !Object.isFrozen(v)) deepFreeze(v);
  }
  return Object.freeze(obj);
}

/**
 * 쓰기 체인 5종 — 봉투 좌표(serviceSeq/blockName/pgmSeq)와 Check→Save(또는 단일 Delete) 스텝.
 * DDL 원문(EXEC dbo._SCAOpenXmlToTemp @xmlDocument,@xmlFlags,@CompanySeq,@ServiceSeq,'<block>','#temp')
 * 실측과 1:1 대조(docs/cp-boom-fab-template-2026/ddl/*_WEB.sql 헤더 주석):
 *   _SDAItemUploadCheck_WEB/_SDAItemUploadSave_WEB           → DataBlock1 (svc 5199 고정 계약, 브리프)
 *   EVDM_SPDProcItemAutoSetMCheck_WEB/…MSave_WEB              → DataBlock2
 *   EVDM_SPDProcItemAutoSetDCheck_WEB/…DSave_WEB               → DataBlock1
 *   EVDM_SPDProcItemAutoCreateCheck_WEB/…CreateSave_WEB        → DataBlock1
 *   EVDM_SPDProcItemAutoCreateDelete_WEB(단일 스텝)             → DataBlock1
 * steps[].input='previous' — Check가 반환한 recordset(추가 검증필드 포함)을 Save 입력으로 넘긴다
 * (bomHubMgmtWrite MGMT_CHAINS의 previous 홉과 동일 관용 — recordsToRows로 Date→YYYYMMDD 정규화 후 전달).
 */
export const CP_BOOM_FAB_CHAINS = deepFreeze({
  items: {
    serviceSeq: 5199, blockName: 'DataBlock1', pgmSeq: CP_BOOM_FAB_PGM.items, allowedTags: ['A', 'D'],
    steps: [
      { sp: '_SDAItemUploadCheck_WEB', input: 'original' },
      { sp: '_SDAItemUploadSave_WEB', input: 'previous' },
    ],
  },
  setM: {
    serviceSeq: 2003162, blockName: 'DataBlock2', pgmSeq: CP_BOOM_FAB_PGM.set, allowedTags: ['A', 'D'],
    steps: [
      { sp: 'EVDM_SPDProcItemAutoSetMCheck_WEB', input: 'original' },
      { sp: 'EVDM_SPDProcItemAutoSetMSave_WEB', input: 'previous' },
    ],
  },
  // requireSingleTag — 세트D는 한 호출에서 A/D를 섞으면 봉투 1개에 서로 다른 처리 의미가 섞인다.
  // 호출자가 액션별로 봉투를 분리하도록 트랜잭션 진입 전(DB 무접촉) 강제한다.
  // ⛔ 'U' 는 allowedTags 에서 뺐다(T4 리뷰 I-3/Q2, 2026-09-04) — SetDSave 의 U 분기는
  //   `UPDATE B … FROM #tmp A JOIN Evdm_TPDProcItemAutoSetD B ON A.Seq=B.Seq AND A.Serl=B.Serl`
  //   (DDL :50-70)로 버전·타임스탬프 대조가 전혀 없는 blind UPDATE 다. 선례 bomHubMgmtWrite 는
  //   정확히 이 위험 때문에 U/D 행에 lock 스냅샷을 요구하고 `_checkConflicts` 로 대조한다 — 이
  //   실행기엔 그 장치가 없으므로(YAGNI로 생략) 태그도 함께 닫아 둔다. P3 에서 낙관적 락을
  //   도입할 때 같은 커밋에서 재개방한다.
  setD: {
    serviceSeq: 2003162, blockName: 'DataBlock1', pgmSeq: CP_BOOM_FAB_PGM.set, allowedTags: ['A', 'D'],
    requireSingleTag: true,
    steps: [
      { sp: 'EVDM_SPDProcItemAutoSetDCheck_WEB', input: 'original' },
      { sp: 'EVDM_SPDProcItemAutoSetDSave_WEB', input: 'previous' },
    ],
  },
  serials: {
    serviceSeq: 2003162, blockName: 'DataBlock1', pgmSeq: CP_BOOM_FAB_PGM.serials, allowedTags: ['A'],
    steps: [
      { sp: 'EVDM_SPDProcItemAutoCreateCheck_WEB', input: 'original' },
      { sp: 'EVDM_SPDProcItemAutoCreateSave_WEB', input: 'previous' },
    ],
  },
  // N3 계약 — 단일 스텝(Delete SP 자체가 원복 대상 17테이블을 전부 처리, 자기 BEGIN TRAN 없음 —
  // 호출자(이 실행기)가 트랜잭션을 잡는다). Status≠0 행이 하나라도 있으면 이 실행기가 반드시 rollback한다
  // (자기삭제 3종은 SP 안에서 이미 실행돼 있으므로 rollback 없이는 원복되지 않는다 — DDL 헤더 주석 §I2 참조).
  serialsDelete: {
    serviceSeq: 2003162, blockName: 'DataBlock1', pgmSeq: CP_BOOM_FAB_PGM.serials, allowedTags: ['D'],
    steps: [
      { sp: 'EVDM_SPDProcItemAutoCreateDelete_WEB', input: 'original' },
    ],
  },
});

/** 체인 정의에서 자동 파생되는 SP 화이트리스트(별도 나열 금지 — 드리프트 방지, bomHubMgmtWrite 동형). */
export const CP_BOOM_FAB_WRITE_SP_WHITELIST = new Set(
  Object.values(CP_BOOM_FAB_CHAINS).flatMap((c) => c.steps.map((s) => s.sp)),
);

/** env 게이트 — 매 호출 시점에 process.env를 재평가한다(모듈 로드 시점 캐시 아님). */
export function isCpBoomWriteEnabled() {
  return process.env.CP_BOOM_FAB_WRITE_ENABLED === 'true';
}

let _inFlight = false;
export function tryAcquireCpBoomLock() { if (_inFlight) return false; _inFlight = true; return true; }
export function releaseCpBoomLock() { _inFlight = false; }

/**
 * 호출자(라우트/리허설)는 execCpBoomChain을 직접 부르지 말고 반드시 이 래퍼로 감싼다.
 * in-flight 락 획득 실패 시 DB 접촉 없이 즉시 { ok:false, code:'BUSY' }를 반환하고, 성공 시
 * try/finally로 락을 반드시 해제한다(fn이 throw해도 락이 영구 점유되지 않음). bomHubMgmtWrite.withMgmtLock 동형.
 * @param {() => Promise<any>} fn
 * @returns {Promise<{ok:false, code:'BUSY', message:string}|any>}
 */
export async function withCpBoomLock(fn) {
  if (!tryAcquireCpBoomLock()) return { ok: false, code: 'BUSY', message: '다른 저장이 실행 중입니다' };
  try {
    return await fn();
  } finally {
    releaseCpBoomLock();
  }
}

// ---------------------------------------------------------------------------
// 행 구성 — 순수함수. cpBoomRules.mjs(boomItems/SET_ORDER)를 정본으로 재사용한다.
// ---------------------------------------------------------------------------

/**
 * 붐 세트 8품목 → items 체인 봉투 행. cpBoomRules.boomItems(D1: 전부 반제품 AssetSeq=4)를 감싸
 * 웹 ①~③ 저장 스키마 필드명으로 매핑한다.
 * @param {string} boomCode
 * @param {string} modelName
 * @returns {object[]} 8행
 */
export function itemRowsFor(boomCode, modelName) {
  return boomItems(boomCode, modelName).map((it) => ({
    WorkingTag: 'A',
    ItemNo: it.item_no,
    ItemName: it.item_name,
    TrunName: it.item_name.replace(/\s+/g, ''), // ItemName 공백 제거(브리프 §2 D1)
    AssetSeq: it.asset_seq,
    UnitSeq: it.unit_seq,
    SMStatus: it.sm_status,
    UMItemClassS: it.um_item_class_s,
    BOMUnitSeq: it.bom_unit_seq,
    IsInherit: '0',
    Spec: '',
    ItemSeq: 0,
  }));
}

/**
 * 세트 헤더(Evdm_TPDProcItemAutoSetM) 1행.
 * @param {number} modelSeq
 * @returns {object}
 */
export function setMRow(modelSeq) {
  return { WorkingTag: 'A', Seq: 0, FactUnit: 2, ModelSeq: modelSeq };
}

/**
 * 세트 상세(Evdm_TPDProcItemAutoSetD) 8행 — SET_ORDER(cpBoomRules.mjs)를 순회하며 각 sort에
 * 대응하는 품목(ItemSeq)과 표준 공정유형(ProcTypeSeq)을 실어 만든다.
 * ★ UMItemClassS는 세트 테이블 컬럼으로 저장되는 **붐 기종 MinorSeq**(=modelSeq)다 — 품목 소분류
 *   20013950이 아니다(cpw2 T1 리뷰 정정, autoset_replace.py:99 set_rows_for와 동일 계약).
 * ★ AssetSeq:4는 Check 검사용 pass-through(테이블 컬럼 없음, 브리프 §2).
 * std_key가 'S01'~'S06' 패턴이면 stdMap에서 실번호(신설 표준 공정흐름유형)를 찾고, '683'/'1843'처럼
 * 숫자 문자열이면 그 자체를 ProcTypeSeq로 쓴다(재사용 표준유형, cpBoomRules.SET_ORDER 주석).
 * @param {number} seq - 세트 헤더 Seq(Evdm_TPDProcItemAutoSetM.Seq)
 * @param {number} modelSeq - 붐 기종 MinorSeq
 * @param {Record<number, {ItemSeq:number}>} itemsBySort - sort(0~7) → 품목 정보(ItemSeq 필수)
 * @param {Record<string, number>} stdMap - S01~S06 → 실제 _TPDProcType.ProcTypeSeq
 * @returns {object[]} 8행
 */
export function setDRows(seq, modelSeq, itemsBySort, stdMap) {
  return SET_ORDER.map(([sort, , stdKey]) => {
    const item = itemsBySort[sort];
    if (!item) throw new Error(`setDRows: sort=${sort} 품목 정보 없음(itemsBySort 결측)`);
    const procTypeSeq = /^S\d\d$/.test(stdKey) ? Number(stdMap?.[stdKey]) : Number(stdKey);
    if (!Number.isInteger(procTypeSeq) || procTypeSeq <= 0) {
      throw new Error(`setDRows: sort=${sort} std_key=${stdKey} ProcTypeSeq 해석 실패(stdMap 결측/오값?)`);
    }
    return {
      WorkingTag: 'A',
      Seq: seq,
      Serl: 0,
      Sort: sort,
      ItemSeq: item.ItemSeq,
      AssetSeq: 4,
      UMItemClassS: modelSeq,
      ProcTypeSeq: procTypeSeq,
      ProcRev: '00',
      ProcRevName: '00',
      BOMRev: '00',
    };
  });
}

/**
 * 호기 자동생성(serials) 조회 결과(EVDM_SPDProcItemAutoCreateQuery_WEB 응답행)에 저장 봉투 공통헤더를
 * 얹는다. `_SCAOpenXmlToTemp` CommonHeader 관용(ksXmlWrite.mjs _serializeRow 주석)과 동일한 필드셋을
 * 여기서 명시 부여한다 — DataSeq/IDX_NO는 블록 내 1-based 순번(호출자가 전달한 배열 순서 기준).
 * @param {object[]} queryRows - 조회 SP 응답 행(Sort/ItemNo/ProcTypeSeq 등 보유)
 * @returns {object[]}
 */
export function serialRowsFromQuery(queryRows) {
  return (queryRows ?? []).map((row, i) => ({
    WorkingTag: 'A',
    Status: 0,
    DataSeq: i + 1,
    IDX_NO: i + 1,
    Selected: '1',
    Result: '',
    ...row,
  }));
}

/**
 * 호기 삭제(serialsDelete) 입력 행 — 호기 품목(ItemSeq, 부모+자식 전부)마다 1행.
 * DDL 계약(EVDM_SPDProcItemAutoCreateDelete_WEB.sql — C2 게이트 "D(삭제)만 허용"): WorkingTag는
 * 반드시 'D', Status는 명시 0(생략 시 SP가 ISNULL로 방어하지만 명시가 원칙 — DDL N1 주석).
 * @param {number[]} itemSeqs - 삭제 대상 호기 품목 ItemSeq 전부(부모+자식)
 * @returns {object[]}
 */
export function serialDeleteRows(itemSeqs) {
  return (itemSeqs ?? []).map((itemSeq) => ({ WorkingTag: 'D', Status: 0, ItemSeq: itemSeq }));
}

// ---------------------------------------------------------------------------
// assertStdMap — 파이썬 std_rules.expected_std_names()를 JS로 복제한 골든(C-1 가드 이식).
// ---------------------------------------------------------------------------

/**
 * 파이썬 ksystem_cli/tools/cp_boom_register/std_rules.py expected_std_names()와 동일 표를 여기 복제한다.
 * 두 정본의 드리프트는 cpBoomFabWrite.test.mjs가 child_process로 파이썬을 직접 호출해 대조한다
 * (골든 재복제가 아니라 실행시점 비교 — 이 표 자체가 잘못 옮겨졌을 가능성까지 잡는다).
 */
export const STD_NAMES_EXPECTED = Object.freeze({
  S01: 'CPT-BOOM 제관',
  S02: 'CPT-BOOM 로봇용접',
  S03: 'CPT-BOOM 수용접',
  S04: 'CPT-BOOM 교정마킹',
  S05: 'CPT-BOOM 가공',
  S06: 'CPT-BOOM 쇼트하도',
});

/**
 * std_map(S01~S06 → 실번호)이 가리키는 표준 공정흐름유형의 실제 이름(_TPDProcType.ProcTypeName)이
 * STD_NAMES_EXPECTED와 정확일치하는지 단언한다. 다른 DB 원장을 혼동해 엉뚱한 표준유형을 링크·세트에
 * 실었을 때, 존재-확인만으로는 조용히 통과하던 것을 막는다(파이썬 std_rules.assert_std_names의 JS 이식).
 * @param {import('mssql').ConnectionPool} pool
 * @param {Record<string, number>} stdMap
 * @throws {Error} 이름 불일치·부재 시(다른 DB 원장 혼동 의심)
 */
export async function assertStdMap(pool, stdMap) {
  const bad = [];
  for (const [key, expName] of Object.entries(STD_NAMES_EXPECTED)) {
    if (!(key in (stdMap ?? {}))) continue; // 이번 실행에 없는 키는 호출자가 별도로 거부
    const seq = Number(stdMap[key]);
    const req = new sql.Request(pool);
    req.input('seq', sql.Int, seq);
    const r = await req.query('SELECT ProcTypeName FROM _TPDProcType WHERE CompanySeq = 1 AND ProcTypeSeq = @seq');
    const got = r.recordset[0]?.ProcTypeName?.trim?.() ?? r.recordset[0]?.ProcTypeName ?? null;
    if (got !== expName) bad.push({ key, seq, got, expected: expName });
  }
  if (bad.length) {
    throw new Error(`표준 유형 이름 불일치(다른 DB 원장 혼동 의심) S01~S06 — ${JSON.stringify(bad)}`);
  }
}

// ---------------------------------------------------------------------------
// 실행기 본체
// ---------------------------------------------------------------------------

/** 실패·dryRun 관측을 원장에 남긴다(있으면). 성공 커밋 경로는 별도로 opts.ledger.record를 쓴다. */
function noteLedger(opts, action, dryRun, code, extra = {}) {
  opts.ledger?.note({ stage: action, dryRun: !!dryRun, code, ...extra });
}

// ---------------------------------------------------------------------------
// [T4 리뷰 I-2, 2026-09-04] 롤백 실패 하드닝 — ksXmlWrite.mjs _runChain R-30 이식.
// 실사고(R-30 원 사고): 롤백 실패를 `catch {}` 로 삼켜 운영 테이블에 잔재가 남았다. 이 도메인은
// 선례보다 위험이 한 단계 높다 — EVDM_SPDProcItemAutoCreateDelete_WEB(serialsDelete)는 C1 가드보다
// 먼저 자기삭제 3테이블을 지우고, 그 롤백 실패는 곧 잔재 확정을 뜻한다(DDL §I2 주석).
// benign = 트랜잭션이 시작되지 않았거나 이미 롤백된 경우 → 잔재 없음. 판별 못 하면 위험으로 취급한다
// (fail-safe) — 그래도 throw 자체는 항상 상위로 전파한다. 조용해지는 것은 "로그·원장 기록"뿐이다.
// ---------------------------------------------------------------------------
const BENIGN_ROLLBACK_RE = /no transaction|not begun|already rolled|no active transaction/i;

/** rollback 실패를 로그 + 원장에 남긴다(무해하면 소음을 만들지 않는다). 무해 여부를 반환. */
function noteRollbackFailure(opts, action, rollbackErr, extra = {}) {
  const benign = BENIGN_ROLLBACK_RE.test(rollbackErr?.message ?? '');
  if (!benign) {
    console.error('[cpBoomFabWrite] ROLLBACK FAILED — 잔재가 남았을 수 있다', {
      action, rollback: rollbackErr?.message, ...extra,
    });
    noteLedger(opts, action, opts.dryRun, 'ROLLBACK_FAILED', { error: String(rollbackErr?.message ?? rollbackErr) });
  }
  return benign;
}

/**
 * CP 붐 제관 웹 P2 쓰기 체인 실행기.
 *
 * **에러 계약**: 게이트/입력검증(GATE_OFF·BAD_USER·EMPTY_ROWS·TOO_MANY_ROWS·BAD_ACTION·BAD_TAG)은
 * 트랜잭션을 열기 **전**에 구조화 실패({ok:false, code})로 반환한다(DB 무접촉). 트랜잭션 진입 이후의
 * 예견된 실패(SP_REJECTED, Status≠0)도 반드시 ROLLBACK 후 {ok:false, code}로 반환하며 이 경계 안에서는
 * throw하지 않는다. 그 밖의 예외(begin/execute/commit 자체 실패, 무동작 커밋 방지 가드 등 인프라성
 * 오류)는 ROLLBACK 시도 후 그대로 throw한다 — 호출자(라우트)가 catch해 500으로 매핑한다.
 *
 * @param {import('mssql').ConnectionPool|null} pool
 * @param {'items'|'setM'|'setD'|'serials'|'serialsDelete'} action
 * @param {object[]} rows - 1~500행.
 * @param {number} userSeq - 양의 정수(로그인 사용자). 아니면 BAD_USER.
 * @param {{dryRun?:boolean, ledger?:{record:Function,note:Function}, label?:string}} [opts]
 * @returns {Promise<
 *   {ok:true, rows:object[], stepRows:{sp:string,rows:object[]}[], dryRun?:true} |
 *   {ok:false, code:'GATE_OFF'|'BAD_USER'|'EMPTY_ROWS'|'TOO_MANY_ROWS'|'BAD_ACTION'|'BAD_TAG'|'SP_REJECTED',
 *    message?:string, rows?:object[]}
 * >}
 */
export async function execCpBoomChain(pool, action, rows, userSeq, opts = {}) {
  if (!isCpBoomWriteEnabled()) {
    noteLedger(opts, action, opts.dryRun, 'GATE_OFF');
    return { ok: false, code: 'GATE_OFF', message: '쓰기 경로가 비활성화되어 있습니다 (CP_BOOM_FAB_WRITE_ENABLED).' };
  }
  if (!Number.isInteger(userSeq) || userSeq <= 0) {
    noteLedger(opts, action, opts.dryRun, 'BAD_USER');
    return { ok: false, code: 'BAD_USER', message: `userSeq는 양의 정수여야 합니다: ${userSeq}` };
  }
  if (!Array.isArray(rows) || rows.length === 0) {
    noteLedger(opts, action, opts.dryRun, 'EMPTY_ROWS');
    return { ok: false, code: 'EMPTY_ROWS', message: `rows는 1건 이상이어야 합니다(현재 ${Array.isArray(rows) ? rows.length : typeof rows})` };
  }
  if (rows.length > 500) {
    noteLedger(opts, action, opts.dryRun, 'TOO_MANY_ROWS');
    return { ok: false, code: 'TOO_MANY_ROWS', message: `rows는 500건 이하여야 합니다(현재 ${rows.length})` };
  }
  if (!Object.hasOwn(CP_BOOM_FAB_CHAINS, action)) {
    noteLedger(opts, action, opts.dryRun, 'BAD_ACTION');
    return { ok: false, code: 'BAD_ACTION', message: `알 수 없는 action: ${action}` };
  }
  const chain = CP_BOOM_FAB_CHAINS[action];
  const badTag = rows.find((r) => !chain.allowedTags.includes(r.WorkingTag));
  if (badTag) {
    noteLedger(opts, action, opts.dryRun, 'BAD_TAG');
    return { ok: false, code: 'BAD_TAG', message: `허용되지 않는 WorkingTag: ${badTag.WorkingTag}` };
  }
  if (chain.requireSingleTag) {
    const tags = new Set(rows.map((r) => r.WorkingTag));
    if (tags.size > 1) {
      noteLedger(opts, action, opts.dryRun, 'BAD_TAG');
      return { ok: false, code: 'BAD_TAG', message: `${action} 체인은 WorkingTag를 섞을 수 없습니다(봉투 분리 강제): ${[...tags].join(',')}` };
    }
  }

  const tx = new sql.Transaction(pool);
  try {
    await tx.begin();
    let prevRows = null;
    let lastRows = null;
    const stepEchoes = [];
    for (const step of chain.steps) {
      if (!CP_BOOM_FAB_WRITE_SP_WHITELIST.has(step.sp)) {
        throw new Error(`SP not in write whitelist: ${step.sp}`);
      }
      const inputRows = step.input === 'previous' && prevRows ? prevRows : rows;
      const envelope = buildWriteEnvelope(inputRows, chain.blockName);
      const req = new sql.Request(tx);
      req.input('xmlDocument', sql.NVarChar(sql.MAX), envelope);
      req.input('xmlFlags', sql.Int, 2);
      req.input('ServiceSeq', sql.Int, chain.serviceSeq);
      req.input('WorkingTag', sql.NVarChar(10), '');
      req.input('CompanySeq', sql.Int, 1);
      req.input('LanguageSeq', sql.Int, 1);
      req.input('UserSeq', sql.Int, userSeq);
      req.input('PgmSeq', sql.Int, chain.pgmSeq);
      const result = await req.execute(step.sp);
      const out = result.recordset ?? [];
      if (hasErrorRows(out)) {
        // N3 — serialsDelete는 거부 응답에도 자기삭제분 Deleted_* 컬럼이 실려온다(이미 삭제된 뒤
        // rollback으로 원복된다는 사실을 원장에 그대로 남긴다 — DDL 헤더 주석 §N2).
        // [I-2] 거부 사유(Deleted_* 포함 행)를 rollback 시도보다 먼저 원장에 남긴다 — rollback이
        // 실패해도 이 정보는 반드시 남아야 한다(rollback 실패 시 아래에서 던지므로 반환값이 없다).
        noteLedger(opts, action, opts.dryRun, 'SP_REJECTED', { rows: out });
        console.warn(`[cpBoomFabWrite] ${action}/${step.sp} rolled back (Status != 0)`);
        try {
          await tx.rollback();
        } catch (rollbackErr) {
          noteRollbackFailure(opts, action, rollbackErr, { context: 'SP_REJECTED', sp: step.sp, rows: out });
          const wrapped = new Error(
            `${step.sp} SP_REJECTED 후 rollback 실패 — 원복 확인 필요: ${rollbackErr?.message ?? rollbackErr}`,
          );
          wrapped.cause = rollbackErr;
          wrapped.rollbackFailed = true;
          wrapped.spRejectedRows = out;
          wrapped._cpBoomHandled = true; // 아래 catch(err)의 2차 rollback·note 를 건너뛴다(중복 방지)
          throw wrapped;
        }
        return { ok: false, code: 'SP_REJECTED', rows: out, message: firstErrorMessage(out) };
      }
      // [I-1] 무동작 커밋 방지 — 종결 SP 5종 전부 마지막 스텝이 echo 다(DDL 실측, 이 도메인에는
      // StkQtySum/InfoUpdate 류의 "성공=무-echo" 스텝이 없다). 따라서 마지막 스텝 포함 전 스텝에서
      // 0행은 예외 없이 이상 신호다 — 봉투 블록명 불일치로 OPENXML이 0행을 파싱한 채 조용히 커밋되는
      // 사고 클래스(ksXmlWrite.mjs 주석 참조)를 막는다. 향후 무-echo 성공 스텝이 생기면 그때 체인에
      // 명시적 예외 플래그를 추가한다(현재는 5체인 전부 해당 없음).
      if (out.length === 0) {
        throw new Error(`${step.sp} 0행 — 봉투 미적중 의심, 무동작 커밋 방지 중단`);
      }
      prevRows = recordsToRows(out);
      lastRows = out;
      stepEchoes.push({ sp: step.sp, rows: out });
    }
    if (opts.dryRun) {
      await tx.rollback();
      noteLedger(opts, action, true, 'OK');
      return { ok: true, dryRun: true, rows: lastRows, stepRows: stepEchoes };
    }
    await tx.commit();
    opts.ledger?.record(action, lastRows);
    return { ok: true, rows: lastRows, stepRows: stepEchoes };
  } catch (err) {
    if (err && err._cpBoomHandled) throw err; // SP_REJECTED 분기가 이미 rollback·note 를 마쳤다(중복 방지)
    try {
      await tx.rollback();
    } catch (rollbackErr) {
      noteRollbackFailure(opts, action, rollbackErr, { originalError: err?.message ?? String(err) });
      if (err && typeof err === 'object') {
        err.rollbackFailed = true;
        err.rollbackError = rollbackErr;
      }
    }
    noteLedger(opts, action, opts.dryRun, 'ERROR', { error: String(err?.message ?? err) });
    throw err;
  }
}
