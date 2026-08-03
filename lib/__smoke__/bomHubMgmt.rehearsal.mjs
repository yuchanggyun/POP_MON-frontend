// frontend/lib/__smoke__/bomHubMgmt.rehearsal.mjs
// BOMHub 관리(2003430) 쓰기 리허설 — .206 운영 실측, 전 케이스 execMgmtChain(..., {dryRun:true})
// (TRAN 내 전 스텝 실행 후 tx.rollback) 경유. 영구 변경 0 이 불변식 — 각 단계 후 독립 재카운트로 증명.
// dryRun 없는 commit 경로는 이 스크립트에서 절대 호출하지 않는다.
//
// 실행: cd frontend && node lib/__smoke__/bomHubMgmt.rehearsal.mjs
// (게이트는 아래 process.env 인라인 설정으로 이 프로세스에만 한정 — .env 파일에 쓰지 않는다.
//  선례: lib/__smoke__/examReg.control.mjs)
//
// [Task 8 정리] run3(evidence/rehearsal.md) 이후 STEP 0 권한 쿼리 + STEP 10 rejOrderInfoSeq 조회를
// 문자열 보간(template literal)에서 .input() 파라미터화로 교체 — db-safety.md 파라미터화 원칙 정합.
// 값·쿼리 로직·기대 결과는 변경 없음(재실행 불요, 코드 정리만).
process.env.BOMHUB_MGMT_WRITE_ENABLED = 'true';

import { getPool, sql } from '../db.mjs';
import {
  MGMT_PGM_SEQ, MGMT_CHAINS, MGMT_WRITE_SP_WHITELIST,
  isMgmtWriteEnabled, execMgmtChain, _checkConflicts,
} from '../bomHubMgmtWrite.mjs';
import { buildWriteEnvelope, hasErrorRows, recordsToRows } from '../ksXmlWrite.mjs';
import { queryOrderInfo, queryItems, queryStructures } from '../bomHubMgmt.mjs';

const USER_SEQ = 603; // 유창균/IT팀 — 팀장급 권한 체크(umjdseq=3053008) 통과 실측(아래 STEP 0 재확인)

const failures = [];
function pass(label, detail = '') { console.log(`  [PASS] ${label}${detail ? ' — ' + detail : ''}`); }
function fail(label, detail = '') { console.log(`  [FAIL] ${label}${detail ? ' — ' + detail : ''}`); failures.push(label); }
function check(label, ok, detail = '') { ok ? pass(label, detail) : fail(label, detail); return ok; }
function mustHave(arr, label) {
  if (!Array.isArray(arr) || arr.length === 0) {
    console.error(`\n★★★ 표본 없음(공허 통과 금지) — ${label} — 중단 ★★★`);
    process.exit(1);
  }
  return arr;
}

// ── 카운트 대상: 4 실테이블(MGMT_CHAINS.lock.table) + evdm_TPDSpecBomOrderBuyReq(SP 부수쓰기, 감사 §2)
//    + Log 3종(_SCOMLog 대상, 감사 §2-2). evdm_TPDSpecBomOrderBuyReqLog(794만행)/EVDM_TPDBomPartInfoLog
//    (미존재)는 범위 밖 — 근거: docs/superpowers/specs/_discovery/2026-08-03-bomhub-mgmt-write-audit.md §2-2
const COUNT_SQL = `
  SELECT 'Evdm_TPDSpecOrderInfo' AS tbl, COUNT(*) AS n FROM Evdm_TPDSpecOrderInfo
  UNION ALL SELECT 'Evdm_TPDSpecOrderInfoItem', COUNT(*) FROM Evdm_TPDSpecOrderInfoItem
  UNION ALL SELECT 'Evdm_TPDSpecD', COUNT(*) FROM Evdm_TPDSpecD
  UNION ALL SELECT 'EVDM_TPDBomPartInfo', COUNT(*) FROM EVDM_TPDBomPartInfo
  UNION ALL SELECT 'evdm_TPDSpecBomOrderBuyReq', COUNT(*) FROM evdm_TPDSpecBomOrderBuyReq
  UNION ALL SELECT 'Evdm_TPDSpecOrderInfoLog', COUNT(*) FROM Evdm_TPDSpecOrderInfoLog
  UNION ALL SELECT 'Evdm_TPDSpecOrderInfoItemLog', COUNT(*) FROM Evdm_TPDSpecOrderInfoItemLog
  UNION ALL SELECT 'Evdm_TPDSpecDLog', COUNT(*) FROM Evdm_TPDSpecDLog
`;
async function countAll(pool) {
  const rows = (await pool.request().query(COUNT_SQL)).recordset;
  const out = {};
  for (const r of rows) out[r.tbl] = Number(r.n);
  return out;
}
function sameCounts(a, b) {
  const keys = Object.keys(a);
  return keys.every((k) => a[k] === b[k]) && keys.length === Object.keys(b).length;
}
let checkpointNo = 0;
async function recount(pool, pre, label) {
  checkpointNo += 1;
  const cur = await countAll(pool);
  const ok = sameCounts(pre, cur);
  check(`재카운트#${checkpointNo} (${label}) == PRE`, ok, ok ? '' : `PRE=${JSON.stringify(pre)} CUR=${JSON.stringify(cur)}`);
  return cur;
}

// ── 직접 chain 사본 실행기(R8 봉투 미적중 가드용) — execMgmtChain의 내부 tx 루프를 그대로 재현하되
//    action 문자열이 아니라 임의의 chain 객체(사본)를 받는다. _checkConflicts는 그대로 호출한다
//    (우회 없음) — WorkingTag='A' 행이라 실질적으로 락 대조 대상은 아니지만 함수 자체는 실행된다.
async function runChainCopy(pool, chain, rows, userSeq) {
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    const conflicts = await _checkConflicts(tx, chain, rows);
    if (conflicts.length) { await tx.rollback(); return { ok: false, code: 'CONFLICT', conflicts }; }
    let prevRows = null;
    let lastRows = null;
    for (const step of chain.steps) {
      if (!MGMT_WRITE_SP_WHITELIST.has(step.sp)) throw new Error(`whitelist 밖 SP: ${step.sp}`);
      const stepRows = step.input === 'previous' && prevRows ? prevRows : rows.map(({ _lock, _commentLock, ...r }) => r);
      const envelope = buildWriteEnvelope(stepRows, chain.blockName);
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
      if (hasErrorRows(out)) { await tx.rollback(); return { ok: false, code: 'SP_REJECTED', rows: out }; }
      if (out.length === 0 && step !== chain.steps[chain.steps.length - 1]) {
        throw new Error(`${step.sp} 0행 — 봉투 미적중 의심(감사 R8), 무동작 커밋 방지 중단`);
      }
      prevRows = recordsToRows(out);
      lastRows = out;
    }
    await tx.rollback(); // 항상 dryRun 취급(이 함수는 리허설 전용 — commit 경로 없음)
    return { ok: true, rows: lastRows };
  } catch (err) {
    try { await tx.rollback(); } catch { /* ignore */ }
    throw err;
  }
}

const ORDER_INFO_FIELDS = ['BizUnit', 'SpecSeq', 'ModelSeq', 'SerialNo', 'OrderInfoSeq',
  'SpecDate', 'TargetDvDate', 'DvDate', 'Qty', 'Certi1', 'Certi2', 'Certi3',
  'Chassis', 'Color1', 'Color2', 'Color3', 'Remark'];
function pickOrderInfoFields(src) {
  const row = {};
  for (const f of ORDER_INFO_FIELDS) if (src[f] !== undefined && src[f] !== null) row[f] = src[f];
  return row;
}
const ITEM_FIELDS = ['BizUnit', 'SpecSeq', 'SpecSerl', 'ModelSeq', 'SerialNo', 'OrderInfoSeq',
  'ItemNo', 'Qty', 'Remark', 'DesignCheck', 'ChangeCheck', 'PuCheck', 'ProdCheck',
  'ReleaseYn', 'ReleaseDate', 'ProcSeq', 'WHSeq'];
function pickItemFields(src) {
  const row = {};
  for (const f of ITEM_FIELDS) if (src[f] !== undefined && src[f] !== null) row[f] = src[f];
  return row;
}

async function main() {
  const pool = await getPool();

  // ───────────────────────────────────────────────────────────────────────
  console.log('\n=== STEP 0: 서버 단언 + provenance(M1 정정) + 게이트 확인 + 권한 사전실측(M2) ===');
  // M1 — GETDATE()는 DB 서버의 "로컬" 시각을 naive datetime(오프셋 없음)으로 반환한다. 이 값을 JS
  // Date로 받아 .toISOString()을 찍으면 "Z(UTC)"로 보이지만 실제로는 서버 로컬시각 숫자가 그대로 UTC
  // 라벨을 뒤집어쓴 것뿐이다 — 초판 evidence가 이 오독으로 "UTC 19:49(KST 04:49)"라고 **거꾸로** 적었다
  // (curl 실측 Date 헤더가 같은 시각대에 10:52 GMT였던 것과 대조하면 GETDATE()=19:49는 KST였음이 맞다).
  // 이번엔 SYSDATETIMEOFFSET()으로 서버가 스스로 보고하는 오프셋을 함께 받아 라벨을 기계적으로 고정한다.
  const srv = (await pool.request().query('SELECT @@SERVERNAME s, DB_NAME() d, SUSER_SNAME() u, GETDATE() t, SYSDATETIMEOFFSET() AS tzo')).recordset[0];
  const nodeWallClockUtc = new Date().toISOString(); // Node 프로세스 자체 시계(호스트 OS, 신뢰 가능한 UTC 기준선)
  console.log(`측정: ${srv.s} / ${srv.d} / ${srv.u}`);
  console.log(`  DB GETDATE() 원시값(서버 로컬, 오프셋 없음): ${srv.t.toISOString().replace('Z', '')} — SYSDATETIMEOFFSET() 원시: ${srv.tzo}`);
  console.log(`  Node 프로세스 벽시계(UTC, 신뢰 기준): ${nodeWallClockUtc}`);
  console.log('  READ-ONLY 원칙 — 쓰기는 전부 dryRun 롤백(commit 경로 없음)');
  check('@@SERVERNAME=ERP-DB-MAIN', srv.s === 'ERP-DB-MAIN', srv.s);
  check('DB_NAME()=EVDM', srv.d === 'EVDM', srv.d);
  check('isMgmtWriteEnabled()=true(이 프로세스 한정)', isMgmtWriteEnabled() === true);

  // M2 — "userSeq=603이 팀장급 권한을 통과한다"는 이전 evidence 문구가 스크립트 밖 1회성 조사에
  // 근거해 재현 불가능했다. EVDM_SPDSpecOrderInfoCheck 원문의 팀장급 판정 쿼리를 그대로 스크립트 안에
  // 실행해 커밋된 산출물 자체로 재현 가능하게 만든다(간접 증거가 아니라 직접 재실측).
  const permRows = (await pool.request()
    .input('userSeq', sql.Int, USER_SEQ)
    .query(`
    SELECT A.EmpName, A.EmpSeq, A.EmpID, A.WkDeptName
    FROM _fnAdmEmpOrd(1,'') AS A
    LEFT OUTER JOIN _THROrgPos AS B ON A.PosSeq = B.PosSeq AND B.CompanySeq = 1
    LEFT OUTER JOIN _THRCarCareerGrp AS C ON B.CompanySeq = C.CompanySeq AND B.UMJoSeq = C.UMJoSeq AND B.UMPosLvlSeq = C.UMPosLvlSeq
    WHERE umjdseq = 3053008 AND RetireDate >= GETDATE()
      AND A.EmpSeq = (SELECT EmpSeq FROM _TCAUser WHERE UserSeq = @userSeq)
  `)).recordset;
  console.log(`  권한 사전실측(EVDM_SPDSpecOrderInfoCheck 팀장급 판정 쿼리 그대로): ${JSON.stringify(permRows)}`);
  check(`userSeq=${USER_SEQ} 팀장급 권한(umjdseq=3053008) 실측 통과 — D행 삭제 시 메시지131 오염 방지 사전조건`,
    permRows.length === 1, JSON.stringify(permRows));
  if (failures.length) { console.error('\n서버/게이트/권한 단언 실패 — 중단'); process.exit(1); }

  // ───────────────────────────────────────────────────────────────────────
  console.log('\n=== STEP 1: PRE 카운트 (4 실테이블 + evdm_TPDSpecBomOrderBuyReq + Log 3종) ===');
  const PRE = await countAll(pool);
  console.log(JSON.stringify(PRE, null, 2));

  // ───────────────────────────────────────────────────────────────────────
  console.log('\n=== STEP 2: 표본 결정적 선정(존재 단언) ===');
  // ① D-안전 표본: PBOM(evdm_TPDSpecBomOrderBuyReq) 미연결 + item·structure 존재 — OrderInfoSeq 오름차순 TOP 1
  const noPbomCand = mustHave(
    (await pool.request().query(`
      SELECT TOP 1 OI.OrderInfoSeq, OI.BizUnit, OI.SpecSeq, OI.ModelSeq, OI.SerialNo
      FROM Evdm_TPDSpecOrderInfo OI
      WHERE OI.CompanySeq = 1
        AND NOT EXISTS (SELECT 1 FROM evdm_TPDSpecBomOrderBuyReq BR WHERE BR.CompanySeq = 1 AND BR.OrderInfoSeq = OI.OrderInfoSeq)
        AND EXISTS (SELECT 1 FROM Evdm_TPDSpecOrderInfoItem I WHERE I.CompanySeq = 1 AND I.OrderInfoSeq = OI.OrderInfoSeq)
        AND EXISTS (SELECT 1 FROM Evdm_TPDSpecD D WHERE D.CompanySeq = 1 AND D.BizUnit = OI.BizUnit AND D.SpecSeq = OI.SpecSeq)
      ORDER BY OI.OrderInfoSeq
    `)).recordset,
    'D-안전(PBOM 미연결) OrderInfo 표본',
  );
  const T = noPbomCand[0];
  console.log(`D-안전 표본: OrderInfoSeq=${T.OrderInfoSeq} BizUnit=${T.BizUnit} SpecSeq=${T.SpecSeq} ModelSeq=${T.ModelSeq} SerialNo=${T.SerialNo}`);

  // ② D-거부 표본: PBOM 연결됨 — evdm_TPDSpecBomOrderBuyReq.OrderInfoSeq 오름차순 TOP 1
  const withPbomCand = mustHave(
    (await pool.request().query(`
      SELECT TOP 1 BR.OrderInfoSeq
      FROM evdm_TPDSpecBomOrderBuyReq BR
      WHERE BR.CompanySeq = 1 AND BR.OrderInfoSeq IS NOT NULL AND BR.OrderInfoSeq > 0
      ORDER BY BR.OrderInfoSeq
    `)).recordset,
    'D-거부(PBOM 연결) OrderInfo 표본',
  );
  const rejOrderInfoSeq = withPbomCand[0].OrderInfoSeq;
  console.log(`D-거부 표본: OrderInfoSeq=${rejOrderInfoSeq} (evdm_TPDSpecBomOrderBuyReq 연결 확인)`);

  // ③ 실제 경로(queryOrderInfo/queryItems/queryStructures) 경유 실값(_lock/_commentLock) 취득
  const orderInfoRows = mustHave(
    await queryOrderInfo(pool, { bizUnit: T.BizUnit, specSeq: T.SpecSeq }),
    `queryOrderInfo(bizUnit=${T.BizUnit}, specSeq=${T.SpecSeq})`,
  );
  const sample = orderInfoRows.find((r) => Number(r.OrderInfoSeq) === Number(T.OrderInfoSeq));
  check('표본 OrderInfoSeq가 queryOrderInfo 응답에 존재', !!sample, `OrderInfoSeq=${T.OrderInfoSeq}`);
  check('표본 _lock.LastDateTime 존재(실값)', !!sample?._lock?.LastDateTime, JSON.stringify(sample?._lock));

  const itemRows = mustHave(
    await queryItems(pool, { bizUnit: T.BizUnit, specSeq: T.SpecSeq, orderInfoSeq: T.OrderInfoSeq, modelSeq: T.ModelSeq, serialNo: T.SerialNo }),
    `queryItems(orderInfoSeq=${T.OrderInfoSeq})`,
  );
  const itemSample = [...itemRows].sort((a, b) => a.SpecSerl - b.SpecSerl)[0];
  console.log(`item 표본: SpecSerl=${itemSample.SpecSerl} ItemNo=${itemSample.ItemNo} _lock=${JSON.stringify(itemSample._lock)}`);

  const structRows = mustHave(
    await queryStructures(pool, { bizUnit: T.BizUnit, specSeq: T.SpecSeq }),
    `queryStructures(bizUnit=${T.BizUnit}, specSeq=${T.SpecSeq})`,
  );
  const structSample = [...structRows].sort((a, b) => a.SpecSerl - b.SpecSerl)[0];
  console.log(`structure 표본: SpecSerl=${structSample.SpecSerl} _lock=${JSON.stringify(structSample._lock)}`);

  const commentExisting = itemRows.find((r) => r._commentLock?.LastDateTime);
  const commentMissing = itemRows.find((r) => !r._commentLock?.LastDateTime && String(r.ItemNo ?? '').trim() !== '');
  check('comment 표본① (기존 BomPartInfo 행) 존재', !!commentExisting, commentExisting ? `ItemNo=${commentExisting.ItemNo}` : '');
  check('comment 표본② (첫 코멘트, 행 부재) 존재', !!commentMissing, commentMissing ? `ItemNo=${commentMissing.ItemNo}` : '');
  if (failures.length) { console.error('\n표본 선정 단계 실패 — 중단'); process.exit(1); }

  let cur = PRE;

  // ───────────────────────────────────────────────────────────────────────
  console.log('\n=== STEP 3: orderInfoSave A(dryRun) — 신규행 ===');
  const uniqueSerial = `REHEARSAL-${Date.now()}`; // 중복체크(BizUnit+SpecSeq+ModelSeq+SerialNo) 회피용 유니크값
  const aRow = { WorkingTag: 'A', ...pickOrderInfoFields(sample) };
  delete aRow.OrderInfoSeq;
  aRow.SerialNo = uniqueSerial;
  const rA = await execMgmtChain(pool, 'orderInfoSave', [aRow], USER_SEQ, { dryRun: true });
  console.log('결과:', JSON.stringify(rA));
  check('A dryRun ok:true', rA.ok === true, JSON.stringify(rA));
  check('A dryRun dryRun:true', rA.dryRun === true);
  check('A echo에 입력 필드(BizUnit/SpecSeq/ModelSeq/SerialNo) 그대로 반영', (() => {
    const e = rA.rows?.[0] ?? {};
    return e.BizUnit === aRow.BizUnit && e.SpecSeq === aRow.SpecSeq && e.ModelSeq === aRow.ModelSeq && e.SerialNo === aRow.SerialNo;
  })(), JSON.stringify({ BizUnit: rA.rows?.[0]?.BizUnit, SpecSeq: rA.rows?.[0]?.SpecSeq, ModelSeq: rA.rows?.[0]?.ModelSeq, SerialNo: rA.rows?.[0]?.SerialNo }));
  // ★실측 발견: EVDM_SPDSpecOrderInfoSave 본문 INSERT는 `@OrderInfoSeq + ROW_NUMBER() OVER(...)`를
  // INSERT...SELECT 절에서 직접 계산만 하고 #temp의 OrderInfoSeq 컬럼에 되써넣지 않는다(SP 원문 확인).
  // 최종 `SELECT A.* FROM #temp WHERE WorkingTag<>'D'`가 반환하는 echo의 OrderInfoSeq는 원래 입력값
  // (A행은 미전송이므로 NULL)이 그대로 나온다 — 즉 **Save 응답만으로는 신규 채번값을 알 수 없다**
  // (웹 클라이언트는 저장 후 재조회가 필요). CLAUDE.md 감사 R3(MAX+1 채번, 락 없음)와 별개의 신규 발견.
  check('★발견: A echo의 OrderInfoSeq는 채번값을 반영하지 않음(NULL 그대로) — Save 응답만으로 신규키 확인 불가',
    rA.rows?.[0]?.OrderInfoSeq === null, `echo.OrderInfoSeq=${JSON.stringify(rA.rows?.[0]?.OrderInfoSeq)} (SP 원문상 정상 동작, 재조회 필요)`);
  // M3 — 위 "되써넣지 않는다"는 부재 주장을 서술이 아니라 검색식+건수로 재현 가능하게 만든다.
  // 모집단: EVDM_SPDSpecOrderInfoSave 원문 전체(OBJECT_DEFINITION). 검색식: `#Evdm_TPDSpecOrderInfo`
  // 임시테이블 자신의 OrderInfoSeq 컬럼에 값을 써넣는 UPDATE 패턴. 기대: 0건.
  const saveBody = (await pool.request().input('n', sql.NVarChar(400), 'EVDM_SPDSpecOrderInfoSave')
    .query('SELECT OBJECT_DEFINITION(OBJECT_ID(@n)) AS body')).recordset[0].body;
  const writebackPattern = /UPDATE\s+#Evdm_TPDSpecOrderInfo[\s\S]{0,300}?OrderInfoSeq\s*=/gi;
  const writebackMatches = [...saveBody.matchAll(writebackPattern)];
  console.log(`M3 부재검증: 모집단=EVDM_SPDSpecOrderInfoSave 원문 ${saveBody.length}자, 검색식=/${writebackPattern.source}/gi, 매치=${writebackMatches.length}건`);
  check('M3: #temp.OrderInfoSeq 되써넣기 UPDATE 패턴 0건(근거DB=EVDM, 검색식+모집단 명시)',
    writebackMatches.length === 0, `matches=${writebackMatches.length}`);
  cur = await recount(pool, PRE, 'A dryRun 후');

  // ───────────────────────────────────────────────────────────────────────
  console.log('\n=== STEP 4: orderInfoSave U red-green ===');
  const staleLock = { LastDateTime: new Date(new Date(sample._lock.LastDateTime).getTime() - 1000).toISOString() };
  const uRowStale = { WorkingTag: 'U', ...pickOrderInfoFields(sample), _lock: staleLock };
  const rURed = await execMgmtChain(pool, 'orderInfoSave', [uRowStale], USER_SEQ, { dryRun: true });
  console.log('① stale lock 결과:', JSON.stringify(rURed));
  check('U red: stale _lock → CONFLICT', rURed.ok === false && rURed.code === 'CONFLICT', JSON.stringify(rURed));
  cur = await recount(pool, PRE, 'U red(stale lock) 후');

  // 정확 락 — 직전 재조회로 신선도 확보
  const freshOrderInfo = (await queryOrderInfo(pool, { bizUnit: T.BizUnit, specSeq: T.SpecSeq })).find((r) => Number(r.OrderInfoSeq) === Number(T.OrderInfoSeq));
  const uRowOk = { WorkingTag: 'U', ...pickOrderInfoFields(freshOrderInfo), Remark: `${freshOrderInfo.Remark ?? ''} [REHEARSAL-DRYRUN]`, _lock: freshOrderInfo._lock };
  const rUGreen = await execMgmtChain(pool, 'orderInfoSave', [uRowOk], USER_SEQ, { dryRun: true });
  console.log('② 정확 lock 결과:', JSON.stringify(rUGreen));
  check('U green: 정확 _lock → ok:true, dryRun:true', rUGreen.ok === true && rUGreen.dryRun === true, JSON.stringify(rUGreen));
  cur = await recount(pool, PRE, 'U green(정확 lock) 후');

  // ───────────────────────────────────────────────────────────────────────
  console.log('\n=== STEP 5: orderInfoSave D(dryRun, 정확 락, PBOM 미연결 표본) ===');
  const freshForD = (await queryOrderInfo(pool, { bizUnit: T.BizUnit, specSeq: T.SpecSeq })).find((r) => Number(r.OrderInfoSeq) === Number(T.OrderInfoSeq));
  const dRow = { WorkingTag: 'D', ...pickOrderInfoFields(freshForD), _lock: freshForD._lock };
  const rD = await execMgmtChain(pool, 'orderInfoSave', [dRow], USER_SEQ, { dryRun: true });
  console.log('결과:', JSON.stringify(rD));
  check('D(PBOM 미연결) dryRun ok:true', rD.ok === true && rD.dryRun === true, JSON.stringify(rD));
  cur = await recount(pool, PRE, 'D(PBOM 미연결) dryRun 후');

  // ───────────────────────────────────────────────────────────────────────
  console.log('\n=== STEP 6: itemSave U(dryRun) ===');
  const itemURow = { WorkingTag: 'U', ...pickItemFields(itemSample), Remark: `${itemSample.Remark ?? ''} [REHEARSAL-DRYRUN]`, _lock: itemSample._lock };
  const rItem = await execMgmtChain(pool, 'itemSave', [itemURow], USER_SEQ, { dryRun: true });
  console.log('결과:', JSON.stringify(rItem));
  check('itemSave U dryRun ok:true', rItem.ok === true && rItem.dryRun === true, JSON.stringify(rItem));
  // M(신규 승격) — 로그에만 남아있던 신호(echo의 LastDateTime이 원본 표본보다 최신)를 정식 단언으로
  // 승격한다. Save 본문이 `A.LastDateTime = GETDATE()`로 실제 UPDATE했다는 양성 증거(tx 안에서, 아직
  // rollback 전 echo에 GETDATE() 결과가 실제로 반영돼 있음)다.
  const echoLastDtRaw = rItem.rows?.[0]?.LastDateTime;
  const echoLastDtMs = echoLastDtRaw instanceof Date ? echoLastDtRaw.getTime() : new Date(echoLastDtRaw).getTime();
  const origLastDtMs = new Date(itemSample._lock.LastDateTime).getTime();
  check('itemSave echo LastDateTime이 원본 표본보다 최신(Save의 GETDATE() UPDATE 양성증거)',
    Number.isFinite(echoLastDtMs) && echoLastDtMs > origLastDtMs,
    `echo=${echoLastDtRaw} 원본=${itemSample._lock.LastDateTime}`);
  cur = await recount(pool, PRE, 'itemSave U dryRun 후');

  // ───────────────────────────────────────────────────────────────────────
  console.log('\n=== STEP 7: commentSave 3종 ===');
  // ① 기존 BomPartInfo 행 U(정확 _commentLock) → ok
  const c1Row = {
    WorkingTag: 'U', BizUnit: commentExisting.BizUnit, SpecSeq: commentExisting.SpecSeq,
    SpecSerl: commentExisting.SpecSerl, OrderInfoSeq: commentExisting.OrderInfoSeq, ItemNo: commentExisting.ItemNo,
    DesignComment: '[REHEARSAL-DRYRUN] 기존 코멘트 갱신 테스트', RevisionComment: '[REHEARSAL-DRYRUN]',
    _commentLock: commentExisting._commentLock,
  };
  const rC1 = await execMgmtChain(pool, 'commentSave', [c1Row], USER_SEQ, { dryRun: true });
  console.log('① 기존 행 결과:', JSON.stringify(rC1));
  check('comment① 기존 행 정확 lock → ok:true', rC1.ok === true && rC1.dryRun === true, JSON.stringify(rC1));
  cur = await recount(pool, PRE, 'comment① 기존행 dryRun 후');

  // ② 첫 코멘트(행 부재, _commentLock={LastDateTime:null}) → ok(allowMissingRow 실증)
  const c2Row = {
    WorkingTag: 'U', BizUnit: commentMissing.BizUnit, SpecSeq: commentMissing.SpecSeq,
    SpecSerl: commentMissing.SpecSerl, OrderInfoSeq: commentMissing.OrderInfoSeq, ItemNo: commentMissing.ItemNo,
    DesignComment: '[REHEARSAL-DRYRUN] 첫 코멘트', RevisionComment: '[REHEARSAL-DRYRUN]',
    _commentLock: { LastDateTime: null },
  };
  // I2 — onBeforeRollback으로 tx 안(아직 rollback 전)의 EVDM_TPDBomPartInfo 전체 COUNT를 직접 관측한다.
  // PRE보다 +1이면 "INSERT가 실제로 tx 안에서 일어났다"는 양성 증거(이전까지는 rollback 후 재카운트로
  // "영구변경 0"만 증명했지, 애초에 쓰기 자체가 발생했었는지는 간접 추론이었다).
  let partInfoTxCount = null;
  const rC2 = await execMgmtChain(pool, 'commentSave', [c2Row], USER_SEQ, {
    dryRun: true,
    onBeforeRollback: async (tx) => {
      const r = await new sql.Request(tx).query('SELECT COUNT(*) n FROM EVDM_TPDBomPartInfo');
      partInfoTxCount = Number(r.recordset[0].n);
    },
  });
  console.log('② 첫 코멘트 결과:', JSON.stringify(rC2), `| tx 내 EVDM_TPDBomPartInfo COUNT=${partInfoTxCount}(PRE=${PRE.EVDM_TPDBomPartInfo})`);
  check('comment② 첫 코멘트(행 부재) → ok:true(allowMissingRow)', rC2.ok === true && rC2.dryRun === true, JSON.stringify(rC2));
  check('comment② echo rows.length>0(빈 응답 아님)', Array.isArray(rC2.rows) && rC2.rows.length > 0, JSON.stringify(rC2.rows));
  check('comment② tx 내 EVDM_TPDBomPartInfo COUNT == PRE+1 (INSERT 실제 발생 양성증거, rollback 전)',
    partInfoTxCount === PRE.EVDM_TPDBomPartInfo + 1, `tx내=${partInfoTxCount} PRE=${PRE.EVDM_TPDBomPartInfo}`);
  cur = await recount(pool, PRE, 'comment② 첫코멘트 dryRun 후');

  // ③ 행 부재 + 가짜 타임스탬프 스냅 → CONFLICT
  const c3Row = { ...c2Row, _commentLock: { LastDateTime: '2020-01-01T00:00:00.000Z' } };
  const rC3 = await execMgmtChain(pool, 'commentSave', [c3Row], USER_SEQ, { dryRun: true });
  console.log('③ 행 부재+가짜 스냅 결과:', JSON.stringify(rC3));
  check('comment③ 행 부재+가짜 타임스탬프 → CONFLICT', rC3.ok === false && rC3.code === 'CONFLICT', JSON.stringify(rC3));
  cur = await recount(pool, PRE, 'comment③ 가짜스냅 dryRun 후');

  // ───────────────────────────────────────────────────────────────────────
  console.log('\n=== STEP 8: structureDelete D(dryRun) — DCheck→previous 홉 + fields red-green ===');
  // ① forged ControlNo → CONFLICT (red)
  const structForged = { WorkingTag: 'D', BizUnit: T.BizUnit, SpecSeq: T.SpecSeq, SpecSerl: structSample.SpecSerl, _lock: { ...structSample._lock, ControlNo: 'FORGED-9999' } };
  const rSRed = await execMgmtChain(pool, 'structureDelete', [structForged], USER_SEQ, { dryRun: true });
  console.log('① forged ControlNo 결과:', JSON.stringify(rSRed));
  check('structureDelete red: forged ControlNo → CONFLICT', rSRed.ok === false && rSRed.code === 'CONFLICT', JSON.stringify(rSRed));
  cur = await recount(pool, PRE, 'structureDelete red(forged) 후');

  // ② 정확 fields → ok, DCheck echo(stepRows[0])로 행 존재 확인 + tx 내 COUNT 델타로 DELETE 양성증거 (green)
  const structOk = { WorkingTag: 'D', BizUnit: T.BizUnit, SpecSeq: T.SpecSeq, SpecSerl: structSample.SpecSerl, _lock: structSample._lock };
  let structDTxCount = null;
  const rSGreen = await execMgmtChain(pool, 'structureDelete', [structOk], USER_SEQ, {
    dryRun: true,
    onBeforeRollback: async (tx) => {
      const r = await new sql.Request(tx).query('SELECT COUNT(*) n FROM Evdm_TPDSpecD');
      structDTxCount = Number(r.recordset[0].n);
    },
  });
  console.log('② 정확 fields 결과:', JSON.stringify(rSGreen), `| tx 내 Evdm_TPDSpecD COUNT=${structDTxCount}(PRE=${PRE.Evdm_TPDSpecD})`);
  check('structureDelete green: 정확 fields → ok:true', rSGreen.ok === true && rSGreen.dryRun === true, JSON.stringify(rSGreen));
  // I2 — stepRows[0]은 DCheck(비최종 스텝) echo. D 태그는 SpecSerl 재부여 로직(`WHERE WorkingTag='A'`만
  // 해당, §발견 참조)의 적용 대상이 아니므로 "재부여"가 아니라 "행 존재 + 입력 SpecSerl 그대로 보존"을
  // 검증한다 — 이것이 브리프가 의도한 "행 존재" 확인의 정확한 형태다(§5-2에서 Save 최종 echo가 D태그를
  // 필터하는 것과 대비해, Check 단계 echo에는 D행이 실제로 존재함을 보여준다).
  const dcheckEcho = rSGreen.stepRows?.find((s) => s.sp === 'EVDM_SPDSpecStructureDCheck');
  check('structureDelete stepRows[DCheck] echo에 D행 존재(1건) + SpecSerl 보존',
    dcheckEcho?.rows?.length === 1 && Number(dcheckEcho.rows[0].SpecSerl) === Number(structSample.SpecSerl),
    JSON.stringify(dcheckEcho));
  // ★실측 발견: EVDM_SPDSpecStructureSave 본문 최종 `SELECT A.* FROM #temp WHERE WorkingTag<>'D'`가
  // WorkingTag='D' 행을 결과에서 명시적으로 제외한다(SP 원문 확인) — orderInfoSave의 D도 동일 패턴
  // (`WHERE WorkingTag<>'D'`, STEP 5에서도 rows:[] 관찰). 즉 **D dryRun의 Save 최종 echo(rows, 위
  // stepRows와 별개)는 항상 빈 배열이 정상 동작**이며 "SpecSerl 재부여 echo 확인"은 이 체인(D)의
  // 최종 응답에는 적용되지 않는다 — 브리프 문면과 실측이 갈리는 지점(정직 기록, §5-2와 동일 사실).
  // execMgmtChain은 마지막 스텝의 0행을 무동작 커밋 방지 가드 대상에서 제외하므로(마지막 스텝만 예외)
  // ok:true로 정상 반환된다. → 위 stepRows[DCheck] 단언이 "행 존재"를 대신 증명한다.
  check('★발견: structureDelete D의 Save 최종 echo(rows)는 SP 설계상 빈 배열(WorkingTag<>\'D\' 필터, stepRows[DCheck]와는 별개)',
    Array.isArray(rSGreen.rows) && rSGreen.rows.length === 0, `rows=${JSON.stringify(rSGreen.rows)}`);
  // I2 — tx 안(rollback 전) Evdm_TPDSpecD 전체 COUNT가 PRE-1이면 "DELETE가 실제로 tx 안에서
  // 일어났다"는 양성 증거(이전까지는 rollback 후 재카운트로 "영구변경 0"만 증명).
  check('structureDelete tx 내 Evdm_TPDSpecD COUNT == PRE-1 (DELETE 실제 발생 양성증거, rollback 전)',
    structDTxCount === PRE.Evdm_TPDSpecD - 1, `tx내=${structDTxCount} PRE=${PRE.Evdm_TPDSpecD}`);
  cur = await recount(pool, PRE, 'structureDelete green(정확) 후');

  // ───────────────────────────────────────────────────────────────────────
  console.log('\n=== STEP 9: 봉투 미적중 가드(R8) — serviceSeq=0 체인 사본 직접 실행 ===');
  const badChain = { ...MGMT_CHAINS.orderInfoSave, serviceSeq: 0 };
  const guardRow = { WorkingTag: 'A', BizUnit: T.BizUnit, SpecSeq: T.SpecSeq, ModelSeq: T.ModelSeq, SerialNo: `REHEARSAL-R8-${Date.now()}` };
  let guardThrew = false;
  let guardDetail = '';
  try {
    await runChainCopy(pool, badChain, [guardRow], USER_SEQ);
  } catch (e) {
    guardThrew = true;
    // ★실측 발견: 예상(감사 R8 "조용한 RETURN 0행")과 실제가 갈렸다 — serviceSeq=0으로
    // _SCAOpenXmlToTemp가 DataBlock2 필드 매핑에 실패하면 #Evdm_TPDSpecOrderInfo 임시테이블이
    // `CREATE TABLE #Evdm_TPDSpecOrderInfo (WorkingTag NCHAR(1) NULL)` 상태(WorkingTag 컬럼 1개)로
    // 남는다. Check 본문이 곧바로 `UPDATE ... JOIN (SELECT BizUnit,SpecSeq,... FROM #temp ...)`처럼
    // 없는 컬럼을 참조해 SQL Server가 "Invalid column name 'Status'/'BizUnit'/..." 컴파일 오류를
    // 즉시 던진다 — execMgmtChain의 "0행이면 throw"(코드 레벨 가드) 이전에 SQL 자체가 먼저 실패한다.
    // 즉 실제 실패 모드는 우리 코드의 "0행 감지"가 아니라 **DB 엔진의 즉각적 컴파일 오류**이며, 이쪽이
    // 오히려 더 이르고 더 강한 차단이다(부분 실행 자체가 안 됨). 두 경로 모두 execMgmtChain catch에서
    // tx.rollback() 후 rethrow → 영구 변경 0(아래 재카운트로 증명)은 동일하게 보장된다.
    const precedingMsgs = e?.precedingErrors?.map((pe) => pe.message).join(' | ') ?? '';
    guardDetail = `code=${e?.code} message="${e?.message}" precedingErrors=[${precedingMsgs}]`;
  }
  console.log(`throw 발생=${guardThrew}, ${guardDetail}`);
  check('R8 가드: serviceSeq=0 → throw 발생(무동작 커밋 방지)', guardThrew, guardDetail);
  check('★발견: 실패 모드가 감사 예상("조용한 0행")과 다름 — SQL 컴파일 오류(Invalid column name, 임시테이블 컬럼 미생성)로 더 이르게 차단',
    /Invalid column name/i.test(guardDetail), guardDetail);
  cur = await recount(pool, PRE, 'R8 가드(throw+rollback) 후');

  // ───────────────────────────────────────────────────────────────────────
  console.log('\n=== STEP 10: Check 거부 실증 — PBOM 연결된 OrderInfo D(1044 다음 작업이 진행되어서...) ===');
  // queryOrderInfo는 bizUnit/specSeq 파라미터가 필요 — 먼저 표본의 BizUnit/SpecSeq를 직접 조회한다.
  const rejMeta = (await pool.request()
    .input('rejOrderInfoSeq', sql.Int, rejOrderInfoSeq)
    .query('SELECT BizUnit, SpecSeq, ModelSeq, SerialNo FROM Evdm_TPDSpecOrderInfo WHERE CompanySeq=1 AND OrderInfoSeq=@rejOrderInfoSeq')).recordset[0];
  const rejOrderInfo = mustHave(
    await queryOrderInfo(pool, { bizUnit: rejMeta.BizUnit, specSeq: rejMeta.SpecSeq }),
    `queryOrderInfo(rejOrderInfoSeq=${rejOrderInfoSeq})`,
  ).find((r) => Number(r.OrderInfoSeq) === Number(rejOrderInfoSeq));
  check('Check거부 표본이 queryOrderInfo 응답에 존재', !!rejOrderInfo, `OrderInfoSeq=${rejOrderInfoSeq}`);
  const rejRow = { WorkingTag: 'D', ...pickOrderInfoFields(rejOrderInfo), _lock: rejOrderInfo._lock };
  const rRej = await execMgmtChain(pool, 'orderInfoSave', [rejRow], USER_SEQ, { dryRun: true });
  console.log('결과:', JSON.stringify(rRej));
  check('D(PBOM 연결) → SP_REJECTED', rRej.ok === false && rRej.code === 'SP_REJECTED', JSON.stringify(rRej));
  check('SP_REJECTED에 Result 메시지 존재', typeof rRej.error === 'string' && rRej.error.length > 0, rRej.error);
  check('메시지가 1044(다음 작업이 진행되어서...) 매칭', /다음 작업이 진행되어서/.test(rRej.error ?? ''), rRej.error);
  cur = await recount(pool, PRE, 'Check거부(SP_REJECTED) 후');

  // ───────────────────────────────────────────────────────────────────────
  console.log('\n=== STEP 11: POST 카운트 == PRE 전항목 ===');
  const POST = await countAll(pool);
  console.log(JSON.stringify(POST, null, 2));
  check('POST == PRE (전항목, Log 3종 포함)', sameCounts(PRE, POST), `PRE=${JSON.stringify(PRE)} POST=${JSON.stringify(POST)}`);

  console.log(`\n=== 요약: ${failures.length === 0 ? 'ALL PASS' : `${failures.length}건 FAIL`} ===`);
  if (failures.length) {
    console.log('FAIL 목록:', failures.join(' | '));
    console.log('\n== REHEARSAL FAILED ==');
    process.exitCode = 1;
  } else {
    console.log('\n== REHEARSAL ALL PASS ==');
  }
  await pool.close();
}

main().catch((e) => {
  console.error('\n★★★ 스크립트 예외 종료 ★★★');
  console.error(e);
  process.exitCode = 1;
});
