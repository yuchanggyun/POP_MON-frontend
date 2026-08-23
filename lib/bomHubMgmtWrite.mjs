// frontend/lib/bomHubMgmtWrite.mjs — BOMHub 관리(2003430) 쓰기 도메인.
// 스텝 좌표·봉투 계약 정본: docs/superpowers/specs/_discovery/2026-08-03-bomhub-mgmt-write-audit.md §1-1·§3
// 실행기 구조 선례: ksXmlWrite.mjs execInvoiceCreateChain(:1053). 원본 SP 12종 자체 TRAN 없음(감사 R2) → 여기서 1 TRAN.
//
// 리뷰 Needs-fixes 반영(2026-08-03, 컨트롤러 지시) — I1~I7 / M1~M6:
//  I1 SP 화이트리스트 어서션(ksXmlWrite:155-157 동형) · I2 previous 홉 recordsToRows(Date→YYYYMMDD)
//  I3 checkConflicts를 _checkConflicts로 export(테스트용) · I4 EMPTY_ROWS 가드(1~500행)
//  I5 withMgmtLock 헬퍼(T5는 이것만 사용) · I6 MISSING_KEY fail-loud(트랜잭션 진입 전)
//  I7 fake-driver 실행기 본체 테스트(bomHubMgmtWrite.test.mjs)
//  M1 Object.hasOwn · M2 Object.freeze(중첩 포함) · M3 tx.begin try 안 + 에러계약 JSDoc
//  M4 conflicts{keys,expected,current} · M5 rollback 시 console.warn · M6 BAD_USER 가드
// 재리뷰 권고 N1~N5 반영(2026-08-03):
//  N1 chain.lock.snapshotField — _checkConflicts가 row._lock을 하드코딩하지 않고 체인별 스냅샷
//     필드(commentSave='_commentLock', 그 외='_lock')를 읽는다. 라우트가 락을 옮겨 실을 필요 제거.
//     스냅샷 필드 자체가 undefined인 U/D 행은 (양쪽 null=일치 규칙과 별개로) 항상 충돌 취급.
//  N2 stripLock이 _lock과 _commentLock 둘 다 제거(봉투에 낙관적 락 메타가 새지 않게)
//  N4 MGMT_WRITE_SP_WHITELIST — Set은 Object.freeze로 진짜 불변이 되지 않는다(add/delete 그대로 동작).
//     라벨을 "동결"이 아니라 "관행상 불변 취급"으로 정정(아래 주석 참조).
//  N5 EMPTY_ROWS(0행)와 TOO_MANY_ROWS(501행+)를 별개 코드로 분리.
// T6 배선 실결함 픽스(2026-08-03) — commentSave는 UI가 항상 WorkingTag='U'로 보낸다(원본 화면 충실,
// SP가 I/U upsert). EVDM_TPDBomPartInfo에 행이 아직 없는 품목의 **첫 코멘트**는 _commentLock이
// {LastDateTime:null}(대조 불가 표시)인데 현재 행도 없어 "행 소멸=충돌" 규칙에 걸려 항상 409가 났다 —
// 구조적으로 첫 코멘트 등록이 불가능했던 버그. `lock.allowMissingRow`로 이 조합만 통과시킨다(아래).
// 최종 whole-branch 리뷰 반영(2026-08-03) — I-1/M-2:
//  I-1 coerceRow에 rejectValues 가드(itemSave/commentSave, ItemNo='-' 거부) — `ISNULL(A.ItemNo,'-')`
//     표시 가공값을 그대로 재저장하면 NULL→'-' 오염 + BomPartInfo에 키 '-' 쓰레기 행이 생긴다.
//  M-2 coerceRow에 requiredOnAdd 가드(orderInfoSave A행 — BizUnit/SpecSeq/ModelSeq/SerialNo, 감사 §4
//     NOT NULL) — .226엔 NOT NULL 제약이 없어 개발DB 검증으로는 안 잡히는 부류라 코드로 선제 차단.
// (M-1 buildCommentSaveRows ItemNo dedupe는 pages/bom-hub-mgmt/index.js, 이 파일 범위 밖)
import { sql } from './db.mjs';
import { buildWriteEnvelope, hasErrorRows, firstErrorMessage, recordsToRows } from './ksXmlWrite.mjs';

export const MGMT_PGM_SEQ = 2003430;
// M5 — 이 함수는 process.env를 매 호출 시점에 읽는다(모듈 로드 시점 캐시 아님) — 그래서 리허설류
// 스크립트가 최상단에서 `process.env.BOMHUB_MGMT_WRITE_ENABLED='true'`를 인라인 설정하면, import 순서와
// 무관하게 그 시점 **이후의 모든 execMgmtChain 호출**에 즉시 반영된다(반대로 이후 삭제하면 즉시 잠김).
export function isMgmtWriteEnabled() { return process.env.BOMHUB_MGMT_WRITE_ENABLED === 'true'; }

let _inFlight = false;
export function tryAcquireMgmtLock() { if (_inFlight) return false; _inFlight = true; return true; }
export function releaseMgmtLock() { _inFlight = false; }

/**
 * I5 — T5(API 라우트)는 execMgmtChain을 직접 부르지 말고 반드시 이 래퍼로 감싼다.
 * in-flight 락 획득 실패 시 DB 접촉 없이 즉시 { ok:false, code:'BUSY', error } 를 반환하고, 성공 시
 * try/finally로 락을 반드시 해제한다(fn이 throw해도 락이 영구 점유되지 않음).
 * @param {() => Promise<any>} fn - execMgmtChain(...) 호출을 감싸는 콜백
 * @returns {Promise<{ok:false, code:'BUSY', error:string}|any>}
 */
export async function withMgmtLock(fn) {
  if (!tryAcquireMgmtLock()) return { ok: false, code: 'BUSY', error: '다른 저장이 실행 중입니다' };
  try {
    return await fn();
  } finally {
    releaseMgmtLock();
  }
}

/** M2 — 중첩 객체/배열까지 재귀 동결(체인 정의는 모듈 로드 후 절대 변형되면 안 되는 계약 상수). */
function deepFreeze(obj) {
  for (const v of Object.values(obj)) {
    if (v && typeof v === 'object' && !Object.isFrozen(v)) deepFreeze(v);
  }
  return Object.freeze(obj);
}

// ★컨트롤러 확정 정정(2026-08-03): structureDelete.lock.fields는 Evdm_TPDSpecD 실컬럼 4종
// (SpecGroupSerl/ControlNo/ManageCode/SpecDetailName) — SpecGroupName은 그 테이블에 없다.
// T3 fetchStructureLocks(bomHubMgmt.mjs)의 _lock 스냅샷과 대칭이어야 checkConflicts 대조가 성립한다.
//
// N1 — lock.snapshotField: _checkConflicts가 대조에 쓸 스냅샷을 row의 어느 필드에서 읽을지 지정한다.
// commentSave만 '_commentLock'(bomHubMgmt.mjs mergeCommentLock이 붙이는 필드, 키 BizUnit+ItemNo —
// SS2 자체 저장용 '_lock'과 별개 테이블/키), 나머지 3종은 기존 '_lock' 그대로. T6 계약이 이걸로 단순화된다:
// UI는 queryItems 응답 행을 가공 없이 그대로 comment 저장 API에 보내면 된다(더 이상 _lock으로
// 옮겨 싣는 매핑을 라우트/클라이언트가 할 필요가 없다 — 체인이 필드명을 알아서 골라 읽는다).
export const MGMT_CHAINS = deepFreeze({
  orderInfoSave: {
    serviceSeq: 2002728, blockName: 'DataBlock2', allowedTags: ['A','U','D'],
    steps: [{ sp: 'EVDM_SPDSpecOrderInfoCheck', input: 'original' }, { sp: 'EVDM_SPDSpecOrderInfoSave', input: 'original' }],
    lock: { table: 'Evdm_TPDSpecOrderInfo', keys: ['OrderInfoSeq'], mode: 'lastdt', fields: [], snapshotField: '_lock' },
  },
  itemSave: {
    serviceSeq: 2002732, blockName: 'DataBlock4', allowedTags: ['U'],
    steps: [{ sp: 'EVDM_SPDSpecOrderInfoItemCheck', input: 'original' }, { sp: 'EVDM_SPDSpecOrderInfoItemSave', input: 'original' }],
    lock: { table: 'Evdm_TPDSpecOrderInfoItem', keys: ['OrderInfoSeq','SpecSerl'], mode: 'lastdt', fields: [], snapshotField: '_lock' },
  },
  // 락 소스는 EVDM_TPDBomPartInfo(키 BizUnit+ItemNo) — SS2 그리드 자체(_lock, OrderInfoSeq+SpecSerl)와
  // 다른 테이블/키라 스냅샷도 별도 필드(_commentLock)에서 읽는다(bomHubMgmt.mjs mergeCommentLock 대칭).
  // allowMissingRow — 원본 화면은 이 SP를 I/U upsert로 쓰고 UI는 항상 WorkingTag='U'만 보낸다.
  // EVDM_TPDBomPartInfo에 아직 행이 없는 품목의 첫 코멘트는 스냅샷이 {LastDateTime:null}이고 현재 행도
  // 없다 — 그 조합만 _checkConflicts가 "신규 upsert"로 통과시킨다(그 외 체인은 행 소멸=충돌 유지).
  // 통제 Critical 2 픽스(2026-08-23) — mode를 'lastdt'→'fields'(DesignComment 값 비교)로 전환한다.
  // 원인은 SP 원본 결함(READ-ONLY .206 OBJECT_DEFINITION 실측): EVDM_SPDSpecOrderInfoItemCommentSave의
  // 기존행 UPDATE 블록(`UPDATE A SET A.PARTBOOKYN=..., A.DESIGNCOMMENT=... FROM EVDM_TPDBomPartInfo A`)이
  // LastDateTime/LastUserSeq를 전혀 갱신하지 않는다 — GETDATE() 갱신은 신규 INSERT 경로에만 있다.
  // 따라서 최초 1회 저장 이후 LastDateTime은 영구 stale이 되어 lastdt 락이 그 이후의 모든 동시수정을
  // 놓친다(충돌 감지 불능). DesignComment 값 자체를 스냅샷·현재값으로 비교하면 SP가 타임스탬프를 안
  // 갱신해도 값이 실제로 달라졌는지는 정확히 잡는다(SP 결함과 무관하게 실효). fields=['DesignComment']만
  // 두고 LastDateTime은 snapshotField 객체에 참고용으로 남긴다(allowMissingRow의 "스냅샷 대조 불가" 판정이
  // 이 필드를 계속 쓴다 — 아래 _checkConflicts JSDoc 참조).
  commentSave: {
    serviceSeq: 2002732, blockName: 'DataBlock4', allowedTags: ['A','U'],
    steps: [{ sp: 'EVDM_SPDSpecOrderInfoItemCommentSave', input: 'original' }],
    lock: { table: 'EVDM_TPDBomPartInfo', keys: ['BizUnit','ItemNo'], mode: 'fields', fields: ['DesignComment'], snapshotField: '_commentLock', allowMissingRow: true },
  },
  // ⚠ BizUnit/SpecSeq는 그리드 행에 자연히 없다(조회 파라미터에만 있음) — 계약 확정(컨트롤러 판정 (b),
  // 2026-08-03): 클라이언트(T6 UI)가 조회 파라미터의 BizUnit/SpecSeq를 각 D행에 실어 보낸다(서버 라우트가
  // 주입하지 않는다). 누락 시 coerceRow(keyFields)와 execMgmtChain(MISSING_KEY)이 이중 검증한다(I6).
  structureDelete: {
    serviceSeq: 2002727, blockName: 'DataBlock3', allowedTags: ['D'],
    steps: [{ sp: 'EVDM_SPDSpecStructureDCheck', input: 'original' }, { sp: 'EVDM_SPDSpecStructureSave', input: 'previous' }],
    lock: { table: 'Evdm_TPDSpecD', keys: ['BizUnit','SpecSeq','SpecSerl'], mode: 'fields',
            fields: ['SpecGroupSerl','ControlNo','ManageCode','SpecDetailName'], snapshotField: '_lock' },
  },
});

// I1 — 체인 정의(MGMT_CHAINS)에 등재된 SP만 실행 가능(선례 ksXmlWrite.mjs MRP_WRITE_SP_WHITELIST 동형).
// N4 — ⚠ Object.freeze(Set)은 Set을 진짜 불변으로 만들지 않는다: freeze는 객체 자신의 속성 추가/삭제만
// 막고, Set.prototype.add/delete는 내부 슬롯을 건드리므로 freeze 이후에도 그대로 동작한다(node -e 실측:
// `Object.freeze(new Set([1])).add(2)` → 예외 없이 size=2). 여기서는 "실수로 재할당되지 않게"만 지키려는
// 의도이고, 원소 자체를 런타임에서 보호하지는 못한다 — 등재 SP 목록의 진짜 불변성은 MGMT_CHAINS가
// deepFreeze로 보장하며(위), 이 Set은 그로부터 매 모듈 로드 시 1회 파생되는 read-through 캐시일 뿐이다.
export const MGMT_WRITE_SP_WHITELIST = new Set(
  Object.values(MGMT_CHAINS).flatMap((c) => c.steps.map((s) => s.sp)),
);

export function _compareLock(mode, snap, current, fields) {
  if (!current) return false; // 행 소멸 = 충돌
  if (mode === 'lastdt') {
    const a = snap?.LastDateTime ? new Date(snap.LastDateTime).getTime() : null;
    const b = current.LastDateTime ? new Date(current.LastDateTime).getTime() : null;
    return a === b;
  }
  return fields.every((f) => String(snap?.[f] ?? '') === String(current[f] ?? ''));
}

/**
 * I3 — 낙관적 락 대조(테스트 export). TRAN 내에서 chain.lock.table을 현재값으로 재조회해
 * row[chain.lock.snapshotField](조회 시점 스냅샷, N1)와 대조한다. WorkingTag='A' 행은 신규행이라
 * 대조 불필요(skip).
 * N1 — 스냅샷 필드 자체가 undefined인 U/D 행(호출자가 락을 아예 안 실은 경우)은 무조건 충돌 취급한다.
 * `_compareLock('lastdt', undefined, {LastDateTime:null}, [])`처럼 스냅샷·현재값이 둘 다 "없음"으로
 * 수렴하면 `_compareLock` 혼자서는 우연히 true(무충돌)를 낼 수 있다 — "양쪽 null=일치"는 스냅샷 **객체가
 * 존재할 때만** 유효한 규칙이므로, 객체 자체의 부재는 여기서 `_compareLock` 호출 전에 걸러 silent-pass를
 * 차단한다.
 * M4 — 충돌 1건당 { keys, expected, current } 형태로 상세를 남긴다(어느 스냅샷이 어떤 현재값과
 * 어긋났는지 UI/로그가 그대로 보여줄 수 있게).
 *
 * T6 실결함 픽스 — chain.lock.allowMissingRow(현재 commentSave만 true): 현재 행이 없고(!current)
 * 스냅샷도 "대조 불가"(snap 자체 undefined 이거나 snap.LastDateTime이 null/undefined)면 충돌이 아니라
 * **신규 upsert 허용**으로 통과시킨다. 원본 화면은 comment SP를 I/U upsert로 쓰고 UI는 항상
 * WorkingTag='U'만 보내므로, 이 예외가 없으면 "아직 코멘트가 없던 품목의 첫 코멘트"가 구조적으로
 * 등록 불가능해진다(행 소멸=충돌 규칙에 걸림). 스냅샷에 실제 타임스탬프가 있는데 행이 없는 경우
 * (그 사이 삭제됨)는 이 예외에 해당하지 않아 여전히 충돌로 남는다 — allowMissingRow가 없는 나머지
 * 3체인은 이 분기 자체를 타지 않으므로 "행 소멸=충돌" 규칙이 그대로 유지된다.
 *
 * 통제 Critical 2 픽스(2026-08-23) 이후에도 위 판정은 그대로 유지된다 — commentSave.lock.mode가
 * 'lastdt'→'fields'(DesignComment)로 바뀌었지만, "스냅샷 대조 불가" 판정 자체는 여전히
 * `snap?.LastDateTime`(mergeCommentLock이 partInfo 행 존재 여부로 채우는 참고 필드, 위 §T6)을 본다 —
 * DesignComment 값 자체와는 무관한 별개 신호(그 시점에 EVDM_TPDBomPartInfo에 행이 있었는지)이므로 두
 * 필드가 스냅샷 객체 안에 공존해도 서로 간섭하지 않는다. 실제 값 대조는 매칭 시(!allowMissingRow 분기)
 * `_compareLock('fields', snap, current, ['DesignComment'])`가 담당.
 */
export async function _checkConflicts(tx, chain, rows) {
  const conflicts = [];
  for (const row of rows) {
    if (!['U','D'].includes(row.WorkingTag)) continue; // A는 대조 불필요
    const snap = row[chain.lock.snapshotField];
    const req = new sql.Request(tx);
    const where = ['CompanySeq=@cs'];
    req.input('cs', sql.Int, 1);
    chain.lock.keys.forEach((k, i) => { req.input(`k${i}`, typeof row[k] === 'number' ? sql.Int : sql.NVarChar(200), row[k]); where.push(`${k}=@k${i}`); });
    const cols = chain.lock.mode === 'lastdt' ? 'LastDateTime' : chain.lock.fields.join(', ');
    const r = await req.query(`SELECT ${cols} FROM ${chain.lock.table} WHERE ${where.join(' AND ')}`);
    const current = r.recordset[0] ?? null;
    const snapTimestamp = snap?.LastDateTime ?? null;
    const matched = !current && chain.lock.allowMissingRow && snapTimestamp === null
      ? true // 신규 upsert 허용(첫 코멘트) — 위 JSDoc 참조
      : snap !== undefined && _compareLock(chain.lock.mode, snap, current, chain.lock.fields);
    if (!matched) {
      conflicts.push({
        keys: Object.fromEntries(chain.lock.keys.map((k) => [k, row[k]])),
        expected: snap ?? null,
        current,
      });
    }
  }
  return conflicts;
}

// N2 — _lock(SS2 자체 저장 스냅샷)과 _commentLock(comment 저장 스냅샷, N1) 둘 다 봉투에서 제거한다.
// 어느 체인이 실행되든 낙관적 락 메타는 SP로 전송되면 안 되는 웹 전용 부가정보다.
function stripLock(rows) { return rows.map(({ _lock, _commentLock, ...rest }) => rest); }

/**
 * BOMHub 관리(2003430) 쓰기 체인 실행기.
 *
 * **에러 계약(M3)**: 게이트/입력검증(GATE_OFF·BAD_USER·EMPTY_ROWS·BAD_ACTION·BAD_TAG·MISSING_KEY)은
 * 트랜잭션을 열기 **전**에 구조화 실패({ok:false, code})로 반환한다. 트랜잭션 진입 이후의 예견된 실패
 * (CONFLICT 낙관적 락 대조 실패, SP_REJECTED Status≠0)도 반드시 ROLLBACK 후 {ok:false, code}로 반환하며
 * 이 경계 안에서는 throw하지 않는다. 그 밖의 예외(begin/execute/commit 자체 실패, 무동작 커밋 방지 가드
 * 등 인프라성 오류)는 ROLLBACK 시도 후 그대로 throw한다 — 호출자(T5 API 라우트)가 catch해 500으로 매핑한다.
 *
 * @param {import('mssql').ConnectionPool|null} pool
 * @param {'orderInfoSave'|'itemSave'|'commentSave'|'structureDelete'} action
 * @param {object[]} rows - 1~500행. WorkingTag='U'|'D' 행은 chain.lock.keys 전 필드를 보유해야 한다.
 *   structureDelete는 BizUnit/SpecSeq가 그리드 행에 자연히 없으므로(조회 파라미터에만 존재) **클라이언트
 *   (T6 UI)가 조회 파라미터의 BizUnit/SpecSeq를 각 D행에 실어 보낸다** — 누락 시 MISSING_KEY.
 * @param {number} userSeq - 양의 정수(로그인 사용자). 아니면 BAD_USER.
 * @param {{dryRun?:boolean, onBeforeRollback?:(tx:import('mssql').Transaction)=>Promise<void>}} [opts]
 *   I2(컨트롤러 승인, additive) — dryRun 전용 관측 2종. 프로덕션(커밋) 경로는 무영향:
 *   ① dryRun 성공 응답에 `stepRows:[{sp,rows}]`(스텝별 echo, 커밋 경로 응답엔 없음)를 추가로 싣는다.
 *   ② `opts.onBeforeRollback`이 주어지고 dryRun이면, 전 스텝 성공 후 **rollback 직전**(같은 tx 안,
 *      아직 커밋도 롤백도 안 된 상태)에 1회 호출한다 — 리허설이 "쓰기가 실제로 tx 안에서 일어났는지"를
 *      COUNT 등으로 직접 관측할 수 있게 한다(그 전까지는 rollback 후 재카운트로 "영구변경 0"만
 *      증명했지 "쓰기 자체가 발생했다"는 양성 증거가 없었다). 커밋 경로·비-dryRun에서는 호출되지 않는다
 *      (rollback 자체를 안 하므로).
 * @returns {Promise<
 *   {ok:true, rows:object[], dryRun?:true, stepRows?:{sp:string,rows:object[]}[]} |
 *   {ok:false, code:'GATE_OFF'|'BAD_USER'|'EMPTY_ROWS'|'TOO_MANY_ROWS'|'BAD_ACTION'|'BAD_TAG'|'MISSING_KEY'|'CONFLICT'|'SP_REJECTED',
 *    rows?:object[], conflicts?:object[], keys?:string[], detail?:object[], error?:string}
 * >}
 */
// ---------------------------------------------------------------------------
// T5 — 요청 본문 검증/좁힘. 감사 §3 봉투 계약(2002728/DataBlock2 63필드, 2002732/DataBlock4 61필드,
// 2002727/DataBlock3 14필드)에서 **화면 그리드가 편집하는 필드만** 화이트리스트한다
// (pages/api/bom-hub-buyreq/write.ts:23-93 ACTION_SPECS+coerce 형태 복제, 이 모듈에 둠 — 라우트는 얇게).
//
// lockField — MGMT_CHAINS[*].lock.snapshotField(N1)와 대칭이어야 한다. commentSave만 '_commentLock',
// 나머지 3종은 '_lock'. coerceRow가 U/D 행에서 이 필드를 하드코딩('_lock')하지 않고 spec.lockField로
// 읽고 요구해야, execMgmtChain._checkConflicts가 기대하는 스냅샷 필드와 어긋나지 않는다(T6 전제 —
// UI가 queryItems 응답 행을 가공 없이 그대로 저장 API에 보낼 수 있다).
const STR = (max) => ({ t: 'str', max });
const INT = { t: 'int' }, NUM = { t: 'num' }, FLAG = { t: 'flag' };
export const ACTION_SPECS = {
  // M-2(최종 whole-branch 리뷰, 2026-08-03) — A행(신규 수주정보) NOT NULL 컬럼 4종(감사 §4).
  // .226엔 NOT NULL 제약이 없어 개발DB 검증으로는 이 결측이 안 잡히는 부류다(db-safety.md 경고) —
  // 여기서 요청 단계에 선제 차단해 그 사각지대를 코드로 메운다.
  orderInfoSave: {
    chain: 'orderInfoSave', keyFields: ['OrderInfoSeq'], lockField: '_lock',
    fields: { BizUnit: INT, SpecSeq: INT, ModelSeq: INT, SerialNo: STR(60), OrderInfoSeq: INT,
      SpecDate: STR(10), TargetDvDate: STR(10), DvDate: STR(10), Qty: NUM,
      Certi1: STR(100), Certi2: STR(100), Certi3: STR(100), Chassis: STR(100),
      Color1: STR(300), Color2: STR(300), Color3: STR(300), Remark: STR(300), DVStatus: STR(20), IsCfm: FLAG },
    mintKeys: ['OrderInfoSeq'], // A행에서 제거(서버 채번 — Save가 MAX+1)
    requiredOnAdd: ['BizUnit', 'SpecSeq', 'ModelSeq', 'SerialNo'],
  },
  // I-1(최종 whole-branch 리뷰, 2026-08-03) — ItemNo='-'는 `EVDM_SPDSpecOrderInfoItemQuery_WEB`이
  // `ISNULL(A.ItemNo,'-')`로 만든 표시 가공값(DB 원값은 NULL)이다. 조회 응답을 그대로 되돌려 저장하면
  // NULL→'-' 오염 + BomPartInfo에 키 '-' 쓰레기 행이 생긴다 — rejectValues로 저장 자체를 차단한다.
  // 통제 Critical 1 픽스(2026-08-23, READ-ONLY .206 실측) — ReleaseDate 상한을 STR(10)→STR(8)로 정정.
  //   ① 실컬럼 Evdm_TPDSpecOrderInfoItem.ReleaseDate = nchar(16)(sys.columns max_length=32바이트/2=16자).
  //   ② 봉투 계약 EVDMCommon._TCAServiceDataBlockSQL(ServiceSeq=2002732, DataBlock4).CrTableSQL은
  //      `ReleaseDate NCHAR(8)`로 선언 — EVDMCommon._TCAServiceDataBlock(DataFieldID='ReleaseDate')도
  //      DataLength=8로 동일 확인(같은 감사에서 ItemNo=200/Remark=1000/DesignCheck=2 등 이미 검증된 필드와
  //      대조해 DataLength 단위=문자수 재확인). OPENXML 셔레딩이 이 선언 길이를 기준으로 하므로 실컬럼(16)
  //      보다 봉투(8)가 더 좁은 병목이다 — min(봉투 8, 실컬럼 16) = 8. 예전 STR(10)은 이미 봉투 상한(8)을
  //      넘겨 있었다(트림 전 값이 8자 초과면 OPENXML 단계에서 조용히 잘릴 위험, 감사 별개 결함).
  //   실무 영향은 미미하다 — ReleaseDate 실값은 156,834행 전수 스캔 결과 비공백 값 0건(전량 공백패딩)이라
  //   trimEnd 후 대부분 빈 문자열(0자)로 수렴한다. 상한 자체보다 아래 coerceRow의 trimEnd가 1차 방어다.
  itemSave: {
    chain: 'itemSave', keyFields: ['OrderInfoSeq', 'SpecSerl'], lockField: '_lock',
    fields: { BizUnit: INT, SpecSeq: INT, SpecSerl: INT, ModelSeq: INT, SerialNo: STR(60), OrderInfoSeq: INT,
      ItemNo: STR(200), Qty: NUM, Remark: STR(1000), DesignCheck: STR(2), ChangeCheck: STR(2), PuCheck: STR(2), ProdCheck: STR(2),
      ReleaseYn: FLAG, ReleaseDate: STR(8), ProcSeq: INT, WHSeq: INT }, mintKeys: [],
    rejectValues: { ItemNo: ['-'] },
  },
  commentSave: {
    chain: 'commentSave', keyFields: ['BizUnit', 'ItemNo'], lockField: '_commentLock',
    fields: { BizUnit: INT, SpecSeq: INT, SpecSerl: INT, OrderInfoSeq: INT, ItemNo: STR(200),
      DesignComment: STR(1000), RevisionComment: STR(1000) }, mintKeys: [],
    rejectValues: { ItemNo: ['-'] },
  },
  // 실측(.206 Evdm_TPDSpecD sys.columns, 2026-08-03): ControlNo=nvarchar(60)(봉투 200보다 실컬럼이 하한
  // → STR(60)), ManageCode=int(4바이트, 봉투는 문자였으나 실컬럼은 정수 → INT). ManageCodeName은 표시용
  // 파생값으로 Evdm_TPDSpecD에 저장되지 않는 필드(화이트리스트는 유지하되 길이는 봉투 상한 STR(100) 그대로).
  structureDelete: {
    chain: 'structureDelete', keyFields: ['BizUnit', 'SpecSeq', 'SpecSerl'], lockField: '_lock',
    fields: { BizUnit: INT, SpecSeq: INT, SpecSerl: INT, SpecGroupSerl: INT, SpecGroupName: STR(200),
      ControlNo: STR(60), ManageCode: INT, ManageCodeName: STR(100), SpecDetailName: STR(200), ProcSeq: INT }, mintKeys: [],
  },
};

/**
 * 요청 행 1건을 spec에 맞춰 좁힌다: 화이트리스트 밖 필드 제거·타입 강제·상한 검증. U/D는 keyFields 전부와
 * spec.lockField 스냅샷(객체)을 요구한다(WorkingTag='A' 행은 신규라 스냅샷 불요, mintKeys로 채번키 제거).
 * I-1 — spec.rejectValues[필드]에 등재된 값(예: ItemNo='-')이 오면 표시 가공값 재저장으로 보고 거부한다.
 * M-2 — spec.requiredOnAdd에 등재된 필드는 WorkingTag='A' 행에서 결측 시 거부한다(NOT NULL 컬럼 선제 검증).
 * @param {object} spec - ACTION_SPECS[action]
 * @param {object} raw - 요청 본문의 행 1건(신뢰 불가 입력)
 * @returns {{row:object,err:null}|{row:null,err:string}}
 */
export function coerceRow(spec, raw) {
  const tag = raw.WorkingTag;
  const row = { WorkingTag: tag };
  for (const [name, def] of Object.entries(spec.fields)) {
    if (raw[name] === undefined || raw[name] === null) continue;
    // I-1 — placeholder 값은 타입 강제보다 먼저 걸러 명확한 거부 사유를 남긴다.
    if (spec.rejectValues?.[name]?.includes(raw[name])) {
      return { row: null, err: `${name} placeholder('${raw[name]}') 행은 저장 불가 — DB 원값이 NULL인 표시 가공값` };
    }
    if (def.t === 'int') { const v = Number(raw[name]); if (!Number.isInteger(v) || v < 0) return { row: null, err: `${name} 정수 아님` }; row[name] = v; }
    else if (def.t === 'num') { const v = Number(raw[name]); if (!Number.isFinite(v) || v < 0) return { row: null, err: `${name} 숫자 아님` }; row[name] = v; }
    else if (def.t === 'flag') { row[name] = (raw[name] === 1 || raw[name] === '1' || raw[name] === true) ? '1' : '0'; }
    else {
      // 사전검증: object/array가 String()으로 "[object Object]"처럼 통과하지 못하게 원시 string/number만 허용.
      if (typeof raw[name] !== 'string' && typeof raw[name] !== 'number') return { row: null, err: `${name} 문자열/숫자 아님` };
      // 통제 Critical 1 픽스(2026-08-23) — nchar 컬럼은 SQL Server가 선언 길이만큼 공백을 우측 패딩해
      // 돌려준다(예: ReleaseDate nchar(16)). 조회 응답을 그대로 되돌려 저장하는 전체행 병합 저장 패턴에서
      // 이 패딩을 그대로 검증하면 실내용이 없어도 상한을 넘겨 저장이 전면 차단된다 — 통제 실측(156,834행
      // 전수 스캔) ReleaseDate 실값 0건인데도 모든 itemSave가 400으로 막혔던 원인. trailing 공백만
      // trimEnd로 제거(leading은 값의 의미일 수 있어 보존)한 뒤 길이를 검증·전송한다. ReleaseDate 외
      // nchar 컬럼(DesignCheck/ChangeCheck/PuCheck/ProdCheck/ReleaseYn 등 FLAG 아닌 STR 분기 전반)에도
      // 동일하게 적용되는 방어라 필드 화이트리스트가 아니라 STR 분기 자체에 둔다.
      const v = String(raw[name]).trimEnd();
      if (v.length > def.max) return { row: null, err: `${name} ${def.max}자 초과` };
      row[name] = v;
    }
  }
  if (tag === 'A') {
    for (const k of spec.mintKeys) delete row[k];
    // M-2 — NOT NULL 컬럼(감사 §4)은 A행 결측 시 SP 호출 전에 거부한다.
    for (const k of spec.requiredOnAdd ?? []) if (row[k] === undefined) return { row: null, err: `A행 ${k} 필수` };
  }
  if (tag === 'U' || tag === 'D') {
    for (const k of spec.keyFields) if (row[k] === undefined) return { row: null, err: `${tag}행 ${k} 필수` };
    const snap = raw[spec.lockField];
    if (!snap || typeof snap !== 'object') return { row: null, err: `${tag}행 ${spec.lockField} 필수` };
    row[spec.lockField] = snap;
  }
  return { row, err: null };
}

export async function execMgmtChain(pool, action, rows, userSeq, opts = {}) {
  if (!isMgmtWriteEnabled()) return { ok: false, code: 'GATE_OFF', error: '쓰기 경로가 비활성화되어 있습니다 (BOMHUB_MGMT_WRITE_ENABLED).' };
  if (!Number.isInteger(userSeq) || userSeq <= 0) { // M6
    return { ok: false, code: 'BAD_USER', error: `userSeq는 양의 정수여야 합니다: ${userSeq}` };
  }
  // I4/N5 — 0행과 501행+는 원인이 다른 별개 실패이므로 코드를 분리한다(0행=보낼 게 없음, 501행+=배치 상한 초과).
  if (!Array.isArray(rows) || rows.length === 0) {
    return { ok: false, code: 'EMPTY_ROWS', error: `rows는 1건 이상이어야 합니다(현재 ${Array.isArray(rows) ? rows.length : typeof rows})` };
  }
  if (rows.length > 500) {
    return { ok: false, code: 'TOO_MANY_ROWS', error: `rows는 500건 이하여야 합니다(현재 ${rows.length})` };
  }
  if (!Object.hasOwn(MGMT_CHAINS, action)) return { ok: false, code: 'BAD_ACTION', error: `알 수 없는 action: ${action}` }; // M1
  const chain = MGMT_CHAINS[action];
  const badTag = rows.find((r) => !chain.allowedTags.includes(r.WorkingTag));
  if (badTag) return { ok: false, code: 'BAD_TAG', error: `허용되지 않는 WorkingTag: ${badTag.WorkingTag}` };

  // I6 — U/D 행이 lock.keys 전 필드를 갖추지 않으면 _checkConflicts가 대조 불가(undefined 키로 조회).
  // 트랜잭션 진입 전 fail-loud(조용한 오조회/오매칭 방지).
  const missingKeyRows = [];
  rows.forEach((r, i) => {
    if (!['U','D'].includes(r.WorkingTag)) return;
    const missing = chain.lock.keys.filter((k) => r[k] === undefined || r[k] === null || r[k] === '');
    if (missing.length) missingKeyRows.push({ index: i, missing });
  });
  if (missingKeyRows.length) return { ok: false, code: 'MISSING_KEY', keys: chain.lock.keys, detail: missingKeyRows };

  const tx = new sql.Transaction(pool);
  try {
    await tx.begin(); // M3 — begin도 try 안(실패 시 catch에서 무해 rollback 시도 후 throw)
    const conflicts = await _checkConflicts(tx, chain, rows);
    if (conflicts.length) {
      await tx.rollback();
      console.warn(`[bomHubMgmtWrite] ${action}/lock-check rolled back (CONFLICT ${conflicts.length}건)`); // M5
      return { ok: false, code: 'CONFLICT', conflicts };
    }

    let prevRows = null;
    let lastRows = null;
    const stepEchoes = []; // I2 — dryRun 응답에만 노출(아래), 스텝별 {sp, rows} 누적
    for (const step of chain.steps) {
      if (!MGMT_WRITE_SP_WHITELIST.has(step.sp)) { // I1
        throw new Error(`SP not in write whitelist: ${step.sp}`);
      }
      const inputRows = step.input === 'previous' && prevRows ? prevRows : stripLock(rows);
      const envelope = buildWriteEnvelope(inputRows, chain.blockName);
      const req = new sql.Request(tx);
      req.input('xmlDocument', sql.NVarChar(sql.MAX), envelope);
      req.input('xmlFlags', sql.Int, 2);
      req.input('ServiceSeq', sql.Int, step.serviceSeq ?? chain.serviceSeq);
      req.input('WorkingTag', sql.NVarChar(10), '');
      req.input('CompanySeq', sql.Int, 1);
      req.input('LanguageSeq', sql.Int, 1);
      req.input('UserSeq', sql.Int, userSeq);
      req.input('PgmSeq', sql.Int, MGMT_PGM_SEQ);
      const result = await req.execute(step.sp);
      const out = result.recordset ?? [];
      if (hasErrorRows(out)) {
        await tx.rollback();
        console.warn(`[bomHubMgmtWrite] ${action}/${step.sp} rolled back (Status != 0)`); // M5
        return { ok: false, code: 'SP_REJECTED', rows: out, error: firstErrorMessage(out) };
      }
      if (out.length === 0 && step !== chain.steps[chain.steps.length - 1]) {
        throw new Error(`${step.sp} 0행 — 봉투 미적중 의심(감사 R8), 무동작 커밋 방지 중단`);
      }
      prevRows = recordsToRows(out); // I2 — 다음 홉 입력은 Date→YYYYMMDD 정규화된 형태로
      lastRows = out;
      stepEchoes.push({ sp: step.sp, rows: out }); // I2 — dryRun 응답 전용(아래에서만 노출)
    }
    if (opts.dryRun) {
      // I2 — rollback 직전(같은 tx, 아직 미확정 상태)에 훅 호출 — 리허설이 COUNT 등으로 "쓰기가 tx
      // 안에서 실제 일어났다"는 양성 증거를 직접 관측할 수 있게 한다. 커밋 경로에는 이 분기 자체가 없다.
      if (typeof opts.onBeforeRollback === 'function') await opts.onBeforeRollback(tx);
      await tx.rollback();
      return { ok: true, dryRun: true, rows: lastRows, stepRows: stepEchoes };
    }
    await tx.commit();
    return { ok: true, rows: lastRows };
  } catch (err) {
    try { await tx.rollback(); } catch (e2) { err.rollbackFailed = true; }
    throw err;
  }
}
