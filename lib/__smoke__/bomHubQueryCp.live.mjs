/**
 * frontend/lib/__smoke__/bomHubQueryCp.live.mjs
 * 실행: cd frontend && node lib/__smoke__/bomHubQueryCp.live.mjs
 *
 * Phase 1 Task 1.2 — queryDivisionPbom(pool, 'cp', ...) 실호출 스모크.
 * 목적: lib/bomHubQuery.mjs가 실제로 EVDM_SPDGroupStructure_CP_PBOMQuery를 통해
 *       PBOM 소요자재 그리드(품번/소요량/재고/PO상태류 컬럼)를 반환하는지 실증하고,
 *       이 SP가 (Phase0 probe의 결론대로) CP 사업부의 주 상세그리드임을 데이터로 재확인한다.
 * READ-ONLY: whitelist된 SP만 EXEC — Phase0에서 delta-0(전이폐포 6종 DML-0 + 라이브 2회) 확정분.
 *
 * 키 발견: evdm_TPDSpecBomOrderBuyReq에서 TOP1 동적 탐색(하드코딩 금지) — Phase0 probe와 동일 패턴.
 */
import { getPool } from '../db.mjs';
import { queryDivisionPbom } from '../bomHubQuery.mjs';

const KEY_SOURCE_TABLE = 'evdm_TPDSpecBomOrderBuyReq';

const pool = await getPool();

try {
  console.log(`=== CP division 실키 동적 탐색 (TOP1, ${KEY_SOURCE_TABLE}) ===`);
  const keyRow = (await pool.request().query(
    `SELECT TOP 1 BizUnit, SpecSeq, SpecSerl, OrderInfoSeq
       FROM ${KEY_SOURCE_TABLE} WHERE SpecSeq > 0 ORDER BY SpecSeq DESC`,
  )).recordset[0];

  if (!keyRow) {
    console.log('CONCERN: 실키 미발견 — 라이브 스모크 실행 불가 (테이블 비어있음)');
    process.exitCode = 1;
  } else {
    console.log('  동적 발견 키:', keyRow);

    const t0 = Date.now();
    const rows = await queryDivisionPbom(pool, 'cp', {
      bizUnit: keyRow.BizUnit,
      specSeq: keyRow.SpecSeq,
      specSerl: keyRow.SpecSerl,
      orderInfoSeq: keyRow.OrderInfoSeq,
    });
    const sec = ((Date.now() - t0) / 1000).toFixed(2);

    console.log(`\n=== queryDivisionPbom(pool, 'cp', ...) 결과 (${sec}s) ===`);
    console.log('rowCount:', rows.length);

    if (rows.length === 0) {
      console.log('CONCERN: rowCount=0 — 이 키에서는 PBOM 그리드가 비어있음 (해당 사양/시리얼에 소요자재 없음 가능성).');
      console.log('  이 키만으로는 "CP 주 상세그리드" 실증이 안 됨 — 다른 키로 재시도 필요.');
      process.exitCode = 1;
    } else {
      console.log('컬럼명(pickPbomColumns 정규화 후):', Object.keys(rows[0]).join(', '));
      console.log('\n첫 행:', JSON.stringify(rows[0], null, 2));
      console.log('\n=== 판정: PASS — CP division이 PBOM 소요자재 그리드를 반환함(rowCount>0) ===');
    }
  }
} catch (e) {
  console.log('CONCERN: 예외 발생 —', e.message);
  console.error(e);
  process.exitCode = 1;
} finally {
  await pool.close();
}
