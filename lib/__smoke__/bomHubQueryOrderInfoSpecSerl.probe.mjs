/**
 * frontend/lib/__smoke__/bomHubQueryOrderInfoSpecSerl.probe.mjs
 * 실행: cd frontend && node lib/__smoke__/bomHubQueryOrderInfoSpecSerl.probe.mjs
 *
 * Phase 2 SpecSerl 핸드오프 조사 — EVDM_SPDSpecOrderInfoQuery_WEB의 RAW recordset이
 * SpecSerl 컬럼을 실제로 반환하는지 실측한다(추측 금지). lib/bomHub.mjs의 queryOrderInfo
 * row 매핑은 현재 SpecSerl을 노출하지 않는다 — 이 프로브로 원인이 "SP가 안 주는 것"인지
 * "매핑에서 누락된 것"인지 가른다.
 *
 * READ-ONLY: 화이트리스트된 EVDM_SPDSpecOrderInfoQuery_WEB만 EXEC.
 */
import { getPool } from '../db.mjs';
import { execQuerySp } from '../ksXml.mjs';

const pool = await getPool();

try {
  console.log('=== CP 실키 동적 탐색 (TOP1, evdm_TPDSpecBomOrderBuyReq WHERE BizUnit=33) ===');
  const keyRow = (await pool.request().query(
    `SELECT TOP 1 BizUnit, SpecSeq, SpecSerl, OrderInfoSeq
       FROM evdm_TPDSpecBomOrderBuyReq WHERE BizUnit = 33 AND SpecSeq > 0 ORDER BY SpecSeq DESC`,
  )).recordset[0];

  if (!keyRow) {
    console.log('CONCERN: BizUnit=33 실키 미발견 — 프로브 실행 불가');
    process.exitCode = 1;
  } else {
    console.log('  동적 발견 키(evdm_TPDSpecBomOrderBuyReq):', keyRow);

    const rows = await execQuerySp(pool, 'EVDM_SPDSpecOrderInfoQuery_WEB', {
      BizUnit: keyRow.BizUnit,
      SpecSeq: keyRow.SpecSeq,
      InOutCheckYN: '0',
      DVStatus: 2000316001,
    });
    console.log(`\n=== EVDM_SPDSpecOrderInfoQuery_WEB RAW recordset (rowCount=${rows.length}) ===`);
    if (rows.length === 0) {
      console.log('CONCERN: rowCount=0 — 이 SpecSeq에서는 order-info가 비어있음. 다른 키로 재시도 필요.');
      process.exitCode = 1;
    } else {
      console.log('RAW 컬럼명 전체:', Object.keys(rows[0]).sort().join(', '));
      console.log('\nSpecSerl 컬럼 존재?', Object.prototype.hasOwnProperty.call(rows[0], 'SpecSerl'));
      // 우리가 탐색한 키의 OrderInfoSeq와 일치하는 행을 찾아 SpecSerl 값 직접 대조
      const match = rows.find((r) => r.OrderInfoSeq === keyRow.OrderInfoSeq);
      console.log('\n탐색키 OrderInfoSeq와 일치하는 행:', match ? JSON.stringify(match, null, 2) : '(없음 — 전체 첫 행 아래 출력)');
      if (!match) console.log(JSON.stringify(rows[0], null, 2));
      if (match && 'SpecSerl' in match) {
        console.log(`\n대조: SP 반환 SpecSerl=${match.SpecSerl} vs evdm_TPDSpecBomOrderBuyReq.SpecSerl=${keyRow.SpecSerl} → ${match.SpecSerl === keyRow.SpecSerl ? '일치' : '불일치(!!)'}`);
      }
    }
  }
} catch (e) {
  console.log('CONCERN: 예외 발생 —', e.message);
  console.error(e);
  process.exitCode = 1;
} finally {
  await pool.close();
}
