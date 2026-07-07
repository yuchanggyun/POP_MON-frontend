// frontend/lib/__smoke__/mrp.smoke.mjs
// BOMHub MRP 조회 실DB 스모크 — READ-ONLY. 쓰기 SP는 존재 확인만(EXEC 금지).
// 실행: cd frontend && node lib/__smoke__/mrp.smoke.mjs
// 대표 케이스는 첫 조회 결과에서 동적 선정 (BizUnit=2/SpecSeq=2002041, agent1 실측 6건 — 데이터 변동 허용)
// ⚠ 2026-07-07 실측(운영 .206/evdm): EVDM_TPDBomHubMRP 및 하위 테이블 전부 0행 — MRP 기능 자체가
//   운영에서 미사용 상태(원본 ERP 표준화면도 빈 그리드로 확인됨). agent1 프로브는 별도 DB 사본
//   (EVDMDEV work)에서 실측된 것으로, 운영 서버에는 그 데이터가 없다. 따라서 마스터→자재집계→상세
//   체인은 "데이터가 있으면 실행, 없으면 SKIP"하는 조건부로 처리한다(FAIL 아님). 대신 자재집계 SP의
//   구조계약(컬럼수 33·동명 PoQty 서수쌍)은 존재하지 않는 OrderSeq로도 검증 가능하므로 데이터 유무와
//   무관하게 항상 실행한다.
import { getPool } from '../db.mjs';
import {
  queryMrpList, queryItems, queryPoDates, queryItemDetails,
  queryRevStock, queryWhStock, queryBizUnits, querySpecs, searchUsers,
} from '../mrp.mjs';
import { execQuerySpArray } from '../ksXml.mjs';

function check(name, cond, detail) {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!cond) process.exitCode = 1;
}

const pool = await getPool();
try {
  // 0. SP 존재 확인 (조회 6 + 쓰기 9 — .206 실서버에 전부 있어야 함)
  const ALL_SPS = [
    'EVDM_SPDBomHubMRPQuery', 'EVDM_SPDBomHubMRPItemQuery', 'EVDM_SPDBomHubMRPItemPODateQuery',
    'EVDM_SPDBomHubMRPItemDetailQuery', 'EVDM_SDAItemRevStkQtyQuery', 'EVDM_SDAItemWHStkQtyQuery',
    'EVDM_SPDBomHubMRPItemUpdate', 'EVDM_SPDBomHubMRPItemMrpConCheck', 'EVDM_SPDBomHubMRPItemMrpCon',
    'EVDM_SPDBomHubMRPInfoCheck', 'EVDM_SPDBomHubMRPInfoUpdate', 'EVDM_SPDBomHubMRPItemCheck',
    'EVDM_SPDBomHubMRPItemDelete', 'EVDM_SPDBomHubMRPItemStkQtySum',
  ];
  for (const sp of ALL_SPS) {
    const r = await pool.request().query(`SELECT OBJECT_ID('dbo.${sp}') AS oid`);
    check(`SP 존재: ${sp}`, r.recordset[0].oid !== null);
  }

  // 1. 콤보 3종 + 사용자 검색
  const biz = await queryBizUnits(pool);
  check('사업부문 콤보', biz.length >= 10, `${biz.length}행 (실측 15)`);
  check('CPT=1 존재', biz.some((b) => b.BizUnit === 1 && b.BizUnitName === 'CPT'));
  const specs = await querySpecs(pool, 1);
  check('사양구조(CPT)', specs.length >= 1 && specs.some((s) => s.SpecSeq === 2002055), `${specs.length}행 (실측 4, BOOM PUMP=2002055)`);
  const users = await searchUsers(pool, '김');
  check('사용자 검색', users.length >= 1 && Number.isInteger(users[0].UserSeq), `${users.length}행`);

  // 2. 마스터 조회 (데이터 유무와 무관하게 예외 없이 배열이면 PASS)
  const masters = await queryMrpList(pool, { bizUnit: 2, specSeq: 2002041, serchFlag: 2000295001 });
  check('MRP 마스터 조회 (예외 없음)', Array.isArray(masters), `${masters.length}행`);
  check('IsCon 정규화', masters.every((m) => m.IsCon === '0' || m.IsCon === '1'), JSON.stringify(masters[0]?.IsCon));

  // 2a. 자재집계 SP 구조계약 — 데이터 독립(존재하지 않는 OrderSeq로도 컬럼 메타는 반환됨)
  const noRows = await queryItems(pool, 999999999);
  check('자재집계 구조계약 (없는 OrderSeq → 0행, 예외 없음)', Array.isArray(noRows) && noRows.length === 0, `${noRows.length}행`);
  const { columns } = await execQuerySpArray(pool, 'EVDM_SPDBomHubMRPItemQuery', { OrderSeq: 999999999 });
  check('자재집계 원본 컬럼계약 (33열·동명 PoQty 서수쌍 15/16)',
    columns.length === 33 && columns[15] === 'PoQty' && columns[16] === 'PoQty',
    JSON.stringify({ len: columns.length, c15: columns[15], c16: columns[16] }));

  // 2b. 조건부 체인 — 마스터 데이터가 있을 때만 자재집계→상세→팝업까지 자동 활성
  if (masters.length === 0) {
    console.log('SKIP 자재집계 체인 — 운영 MRP 데이터 0행 (2026-07-07 실측: 기능 미사용 상태)');
  } else {
    const m0 = masters[0];
    const items = await queryItems(pool, m0.OrderSeq);
    check('자재집계 조회 (33컬럼 서수 매핑)', items.length >= 1 && 'PoQtyCalc' in (items[0] ?? {}), `OrderSeq=${m0.OrderSeq}, ${items.length}행`);
    const it0 = items[0];
    const poDates = await queryPoDates(pool, it0.OrderSeq, it0.OrderSerl);
    check('구매계획일자별 조회', Array.isArray(poDates), `${poDates.length}행`);
    const details = await queryItemDetails(pool, it0.OrderSeq, it0.OrderSerl);
    check('자재집계 상세 조회', Array.isArray(details), `${details.length}행`);

    // 3. 팝업 2종
    const rev = await queryRevStock(pool, it0.ItemNo);
    check('리비전재고 조회', Array.isArray(rev), `${it0.ItemNo} → ${rev.length}행`);
    const wh = await queryWhStock(pool, m0.BizUnit, it0.ItemNo);
    check('창고재고 조회', Array.isArray(wh) && (wh.length === 0 || 'WHName' in wh[0]), `${wh.length}행`);
  }
} catch (e) {
  check('스모크 실행 (예외 없음)', false, e.message);
} finally {
  await pool.close();
}
console.log(process.exitCode ? '== SMOKE FAIL ==' : '== SMOKE ALL PASS ==');
