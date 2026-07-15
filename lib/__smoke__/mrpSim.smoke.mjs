// 시뮬 조회 실DB 스모크 — READ-ONLY. 운영(.206)엔 시뮬 SP 미배포 가능 → SP 존재 시에만 실행 검증.
// 실행: cd frontend && node lib/__smoke__/mrpSim.smoke.mjs  (사본DB 검증은 env 오버라이드)
import { getPool } from '../db.mjs';
import { querySimulate } from '../mrpSim.mjs';
import { queryOrderInfo } from '../bomHub.mjs';

function check(name, cond, detail) {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!cond) process.exitCode = 1;
}
const pool = await getPool();
try {
  const has = await pool.request().query(`SELECT OBJECT_ID('dbo.EVDM_SPDBomHubMRPSimulateV2_WEB') oid`);
  if (has.recordset[0].oid === null) {
    console.log('SKIP 시뮬 SP 미배포 (이 서버=운영일 가능성) — .206 배포 후 재검증');
  } else {
    let orders;
    try {
      orders = await queryOrderInfo(pool, { bizUnit: 2, specSeq: 2002041, inOutCheckYN: true });
    } catch (e) {
      if (!/Could not find stored procedure/i.test(e.message)) throw e;
      // 환경 갭(2026-07-09 실측): EVDM_SPDSpecOrderInfoQuery_WEB는 /bom-hub(-mrp) 프로젝트가
      // .206 운영에만 배포한 _WEB SP — 이 시뮬 SP(사본 EVDMDEV @.71)와 서로 다른 배포 대상이라
      // 사본DB엔 존재하지 않는다(원본 EVDM_SPDSpecOrderInfoQuery는 사본에 있음). 원장 테이블
      // 직접조회로 폴백(읽기전용) — Task1 실측 호기(BizUnit2/SpecSeq2002041/OrderInfoSeq=37,2품목) 우선.
      console.log('INFO EVDM_SPDSpecOrderInfoQuery_WEB 미배포(사본DB) — Evdm_TPDSpecOrderInfo 직접조회 폴백');
      const raw = await pool.request().query(
        `SELECT TOP 5 SpecSeq, OrderInfoSeq FROM dbo.Evdm_TPDSpecOrderInfo
         WHERE BizUnit = 2 AND SpecSeq = 2002041
         ORDER BY CASE WHEN OrderInfoSeq = 37 THEN 0 ELSE 1 END, OrderInfoSeq`
      );
      orders = raw.recordset.map((r) => ({ SpecSeq: r.SpecSeq, OrderInfoSeq: r.OrderInfoSeq }));
    }
    check('호기 목록', orders.length >= 1, `${orders.length}건`);
    const sel = orders.slice(0, 2).map((o) => ({ specSeq: o.SpecSeq, orderInfoSeq: o.OrderInfoSeq }));
    const rows = await querySimulate(pool, 2, sel);
    check('시뮬 실행', Array.isArray(rows), `${rows.length}행`);
    check('결과 컬럼', rows.length === 0 || ('PoQty' in rows[0] && 'OrderQty' in rows[0]), JSON.stringify(Object.keys(rows[0] ?? {})));
  }
} catch (e) { check('스모크 실행', false, e.message); } finally { await pool.close(); }
console.log(process.exitCode ? '== SMOKE FAIL ==' : '== SMOKE ALL PASS ==');
