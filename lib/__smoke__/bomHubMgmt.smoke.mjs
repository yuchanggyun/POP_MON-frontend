// BOMHub 관리(2003430) 조회 5종 실DB 스모크 — READ-ONLY.
// 실행: cd frontend && node lib/__smoke__/bomHubMgmt.smoke.mjs
// 구조: frontend/lib/__smoke__/bomhub.smoke.mjs 복제. 서버 단언은 T2 equiv(bomHubMgmtItemWeb.equiv.mjs) 참조(R3).
//
// 표본(결정적 선정, 존재 단언): FE(2)/굴절붐차(2002042)/EAP36(20013816)/2026_002 → OrderInfoSeq=1101.
// bomhub.smoke.mjs 가 같은 표본으로 이미 실측(2026-07-06) — 동일 원본 테이블(Evdm_TPDSpecOrderInfo 등)을
// 쓰는 관리 화면(2003430)에서도 재사용 가능한 표본이다. EBOM은 그 표본의 대표 품번(FA510-0014E, PBOM
// 조회에서 확인된 첫 행 ItemNo)으로 조회한다.
import { getPool, sql } from '../db.mjs';
import { querySpecs, queryOrderInfo, queryStructures, queryItems, queryEbom } from '../bomHubMgmt.mjs';

// ebomItemNo: 위 표본 호기의 SS2 품번 중 실측으로 EBOM(PLM 인터페이스) 데이터가 있는 품번(184행) —
//   같은 표본의 다른 품번(FA510-0014E 등)은 리프 부품이라 EBOM 0행이 정상이라 대표성이 약해 골랐다.
const CASE = { bizUnit: 2, specSeq: 2002042, orderInfoSeq: 1101, ebomItemNo: 'FA210-2778H' };

function check(name, cond, detail) {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!cond) process.exitCode = 1;
}

/** #3: 서버/DB 단언 — 다른 DB에서 실행되면 즉시 throw (R3, prod-readonly-analysis 정신). */
async function assertServer(pool) {
  const r = await pool.request().query('SELECT @@SERVERNAME AS srv, DB_NAME() AS db');
  const { srv, db } = r.recordset[0];
  if (srv !== 'ERP-DB-MAIN' || db !== 'EVDM') {
    throw new Error(`서버 단언 실패 — ERP-DB-MAIN\\EVDM 전용. 현재 접속: ${srv}/${db}`);
  }
  console.log(`PASS 서버 단언 — ${srv}/${db}`);
}

const pool = await getPool();

try {
  await assertServer(pool);

  // ── 1) 마스터(사양구조 목록) ────────────────────────────────────────────────
  const specs = await querySpecs(pool, { bizUnit: CASE.bizUnit });
  check('마스터 조회 — 표본 존재', specs.length > 0, `${specs.length}건`);
  check('FE 굴절붐차(2002042) 존재', specs.some((s) => s.BizUnit === CASE.bizUnit && s.SpecSeq === CASE.specSeq));

  // ── 2) SS1 수주정보(+_lock) ─────────────────────────────────────────────────
  const orders = await queryOrderInfo(pool, { bizUnit: CASE.bizUnit, specSeq: CASE.specSeq });
  check('수주정보 조회 — 표본 존재', orders.length > 0, `${orders.length}건`);
  const order = orders.find((o) => o.OrderInfoSeq === CASE.orderInfoSeq);
  check('OrderInfoSeq=1101 존재', !!order);
  check('_lock 부착(lastdt)', order && Object.prototype.hasOwnProperty.call(order, '_lock')
    && Object.prototype.hasOwnProperty.call(order._lock, 'LastDateTime'),
    JSON.stringify(order?._lock));

  // 웹 결과 vs .206 직접 SELECT 대표 컬럼 대조 (order-info)
  if (order) {
    const direct = await pool.request()
      .input('cs', sql.Int, 1).input('oi', sql.Int, CASE.orderInfoSeq)
      .query('SELECT BizUnit, SpecSeq, ModelSeq, SerialNo FROM Evdm_TPDSpecOrderInfo WHERE CompanySeq=@cs AND OrderInfoSeq=@oi');
    const d = direct.recordset[0];
    check('order-info 대표 컬럼 대조(BizUnit/SpecSeq/ModelSeq/SerialNo)',
      !!d && d.BizUnit === order.BizUnit && d.SpecSeq === order.SpecSeq
      && d.ModelSeq === order.ModelSeq && d.SerialNo === order.SerialNo,
      JSON.stringify({ direct: d, web: { BizUnit: order.BizUnit, SpecSeq: order.SpecSeq, ModelSeq: order.ModelSeq, SerialNo: order.SerialNo } }));
  }

  // ── 3) SS1 사양구조(+_lock 필드 스냅샷) ─────────────────────────────────────
  const structures = await queryStructures(pool, { bizUnit: CASE.bizUnit, specSeq: CASE.specSeq });
  check('사양구조 조회 — 표본 존재', structures.length > 0, `${structures.length}건`);
  // 리뷰 Critical 픽스(2026-08-03) — Evdm_TPDSpecD 실컬럼에 SpecGroupName이 없어 _lock은 실컬럼 4종만.
  check('_lock 부착(fields, 실컬럼 4종)', structures[0] && Object.prototype.hasOwnProperty.call(structures[0], '_lock')
    && ['SpecGroupSerl', 'ControlNo', 'ManageCode', 'SpecDetailName'].every((k) => k in structures[0]._lock),
    JSON.stringify(structures[0]?._lock));

  // ── 4) SS2 공정품번(+_lock) ──────────────────────────────────────────────────
  const items = await queryItems(pool, { bizUnit: CASE.bizUnit, specSeq: CASE.specSeq, orderInfoSeq: CASE.orderInfoSeq });
  // 표본 특성상 0건 허용 명시: SS2는 사양BOM(공정품번)이 화면에서 저장된 뒤에만 채워지는 그리드라
  // 표본 호기가 아직 저장 이력이 없으면 0행이 정상이다(placeholder materialize-on-read 원본 특성,
  // 이 웹 사본은 placeholder 재생성을 하지 않으므로 원본과 이 지점에서 차이가 날 수 있음 — 설계 §3 허용 차이).
  check('공정품번 조회 — 예외 없음(0건 허용)', Array.isArray(items), `${items.length}건`);
  if (items.length > 0) {
    check('_lock 부착(lastdt)', Object.prototype.hasOwnProperty.call(items[0], '_lock')
      && Object.prototype.hasOwnProperty.call(items[0]._lock, 'LastDateTime'));
    // 리뷰 C1 픽스(2026-08-03) — comment 저장(T6, EVDM_TPDBomPartInfo 키 BizUnit+ItemNo) 낙관적 락은
    // SS2 자체 저장(_lock)과 별도 필드(_commentLock)로 부착돼야 한다.
    check('_commentLock 부착(별도 필드, _lock과 공존)', Object.prototype.hasOwnProperty.call(items[0], '_commentLock')
      && Object.prototype.hasOwnProperty.call(items[0]._commentLock, 'LastDateTime'),
      JSON.stringify({ _lock: items[0]._lock, _commentLock: items[0]._commentLock }));
    const withItemNo = items.find((r) => r.ItemNo && String(r.ItemNo).trim() !== '');
    if (withItemNo) {
      const direct = await pool.request()
        .input('cs', sql.Int, 1).input('bu', sql.Int, CASE.bizUnit).input('no', sql.NVarChar(200), withItemNo.ItemNo)
        .query('SELECT LastDateTime FROM EVDM_TPDBomPartInfo WHERE CompanySeq=@cs AND BizUnit=@bu AND ItemNo=@no');
      const d = direct.recordset[0];
      const expected = d?.LastDateTime instanceof Date ? d.LastDateTime.toISOString() : (d?.LastDateTime ?? null);
      check('_commentLock 대조(EVDM_TPDBomPartInfo 직접 SELECT 일치)',
        withItemNo._commentLock.LastDateTime === expected,
        JSON.stringify({ web: withItemNo._commentLock.LastDateTime, direct: expected, itemNo: withItemNo.ItemNo }));
    } else {
      check('_commentLock 대조 — 표본 중 ItemNo 보유 행 없음(스킵, 대표성 낮음)', true);
    }
  }

  // ── 5) EBOM 요약(GetEbom, lock 없음) ────────────────────────────────────────
  const ebom = await queryEbom(pool, { bizUnit: CASE.bizUnit, itemNo: CASE.ebomItemNo });
  check('EBOM 조회 — 표본 존재(PLM 인터페이스 보유 품번)', ebom.length > 0, `${ebom.length}건`);
  check('EBOM 행 필드 매핑(ItemNo/BOMLevel)', typeof ebom[0]?.ItemNo === 'string' && typeof ebom[0]?.BOMLevel === 'string',
    JSON.stringify({ ItemNo: ebom[0]?.ItemNo, BOMLevel: ebom[0]?.BOMLevel }));
} catch (e) {
  check('스모크 실행 (예외 없음)', false, e.message);
} finally {
  await pool.close();
}

console.log(process.exitCode ? '== SMOKE FAIL ==' : '== SMOKE ALL PASS ==');
