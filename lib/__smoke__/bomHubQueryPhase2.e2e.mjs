/**
 * frontend/lib/__smoke__/bomHubQueryPhase2.e2e.mjs
 * 실행: cd frontend && node lib/__smoke__/bomHubQueryPhase2.e2e.mjs
 *
 * Phase 2 Task 2.1 라이브 스모크 — /api/bom-hub-query/{spec-structures,order-info,pbom} 라우트가
 * 실제로 내부에서 호출하는 lib 함수 체인을 실DB로 검증한다(spec→order→pbom).
 * 공유 dev 서버(:3000/:3002)를 건드리지 않기 위해 next dev를 새로 띄우지 않고, 라우트와 동일한
 * 검증/호출 로직을 이 harness에서 재현한다(라우트 파일이 얇은 wrapper이므로 lib 호출이 핵심).
 * READ-ONLY.
 */
import { getPool } from '../db.mjs';
import { querySpecStructures, queryOrderInfo } from '../bomHub.mjs';
import { queryDivisionPbom } from '../bomHubQuery.mjs';
import { DIVISION_SP } from '../bomHubQueryCodes.mjs';

const pool = await getPool();
let failed = false;

function check(label, cond) {
  console.log(`${cond ? 'PASS' : 'FAIL'} — ${label}`);
  if (!cond) failed = true;
}

try {
  console.log('=== Step 0: pending 게이트 확인 (route가 409로 변환할 대상) ===');
  check('general.pending === true (tbd)', DIVISION_SP.general.pending === true);
  check('clamp.pending === true (web-copy)', DIVISION_SP.clamp.pending === true);
  check('cp.pending === false (실호출 가능)', DIVISION_SP.cp.pending === false);

  console.log('\n=== Step 1: CP 실키 동적 탐색 (TOP1, evdm_TPDSpecBomOrderBuyReq WHERE BizUnit=33) ===');
  const keyRow = (await pool.request().query(
    `SELECT TOP 1 BizUnit, SpecSeq, SpecSerl, OrderInfoSeq
       FROM evdm_TPDSpecBomOrderBuyReq WHERE BizUnit = 33 AND SpecSeq > 0 ORDER BY SpecSeq DESC`,
  )).recordset[0];
  check('실키 발견', !!keyRow);
  console.log('  키:', keyRow);

  console.log('\n=== Step 2: spec-structures (Evdm_SPDSpecMQuery_WEB) — /api/bom-hub-query/spec-structures 동등 호출 ===');
  const specRows = await querySpecStructures(pool);
  const specMatch = specRows.find((r) => r.SpecSeq === keyRow.SpecSeq && r.BizUnit === keyRow.BizUnit);
  check(`spec-structures rowCount>0 (실측 ${specRows.length})`, specRows.length > 0);
  check('spec-structures에 탐색키 SpecSeq/BizUnit 존재', !!specMatch);
  if (specMatch) console.log('  매칭행:', specMatch);

  console.log('\n=== Step 3: order-info (EVDM_SPDSpecOrderInfoQuery_WEB) — /api/bom-hub-query/order-info?division=cp 동등 호출 ===');
  const orderRows = await queryOrderInfo(pool, { bizUnit: keyRow.BizUnit, specSeq: keyRow.SpecSeq, inOutCheckYN: false });
  const orderMatch = orderRows.find((r) => r.OrderInfoSeq === keyRow.OrderInfoSeq);
  check(`order-info rowCount>0 (실측 ${orderRows.length})`, orderRows.length > 0);
  check('order-info에 탐색키 OrderInfoSeq 존재', !!orderMatch);
  if (orderMatch) console.log('  매칭행:', orderMatch);
  check('order-info 행에 SpecSerl 컬럼 없음(핸드오프 조사 재확인)', orderMatch && !('SpecSerl' in orderMatch));

  console.log('\n=== Step 4: pbom (EVDM_SPDGroupStructure_CP_PBOMQuery) — /api/bom-hub-query/pbom?division=cp 동등 호출 ===');
  console.log('  주의: specSerl은 spec-structures/order-info 어느 응답에도 없어 클라이언트가 직접 넘겨야 함(라우트 주석 참조).');
  const t0 = Date.now();
  const pbomRows = await queryDivisionPbom(pool, 'cp', {
    companySeq: 1,
    bizUnit: keyRow.BizUnit,
    specSeq: keyRow.SpecSeq,
    specSerl: keyRow.SpecSerl,
    orderInfoSeq: keyRow.OrderInfoSeq,
  });
  const elapsedMs = Date.now() - t0;
  check(`pbom rowCount>0 (실측 ${pbomRows.length}, ${elapsedMs}ms)`, pbomRows.length > 0);
  if (pbomRows.length) console.log('  첫 행 컬럼 일부:', {
    ItemNo: pbomRows[0].ItemNo, ItemName: pbomRows[0].ItemName, Qty: pbomRows[0].Qty, POYn: pbomRows[0].POYn,
  });

  console.log('\n=== Step 5: division 검증 실패 케이스 (route BAD_PARAM/DIVISION_PENDING과 동일 로직) ===');
  try {
    await queryDivisionPbom(pool, 'clamp', { companySeq: 1, bizUnit: keyRow.BizUnit, specSeq: keyRow.SpecSeq, specSerl: keyRow.SpecSerl, orderInfoSeq: keyRow.OrderInfoSeq });
    check('clamp division은 throw해야 함', false);
  } catch (e) {
    check(`clamp division throw (route는 이를 409 DIVISION_PENDING으로 변환): ${e.message}`, /not web-callable yet/.test(e.message));
  }

  console.log(`\n=== ${failed ? 'FAIL — 일부 검증 실패' : 'PASS — Phase2 CP end-to-end(spec→order→pbom) 전 구간 통과'} ===`);
  console.log(`요약: rowCount spec-structures=${specRows.length} / order-info=${orderRows.length} / pbom=${pbomRows.length}`);
  process.exitCode = failed ? 1 : 0;
} catch (e) {
  console.log('CONCERN: 예외 발생 —', e.message);
  console.error(e);
  process.exitCode = 1;
} finally {
  await pool.close();
}
