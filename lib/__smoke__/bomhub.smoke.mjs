// BOMHub 조회 실DB 스모크 — READ-ONLY 조회 3종을 대표 케이스로 검증.
// 실행: cd frontend && node lib/__smoke__/bomhub.smoke.mjs
// 대표 케이스(2026-07-06 실측): FE(2)/굴절붐차(2002042)/EAP36(20013816)/2026_002
//   → OrderInfoSeq=1101, ProdPlanSeq=553388, PBOM 6,725행(데이터 변동 허용 — 하한만 검증)
import { getPool } from '../db.mjs';
import { querySpecStructures, queryOrderInfo, queryPbom } from '../bomHub.mjs';

const CASE = {
  bizUnit: 2, specSeq: 2002042, modelSeq: 20013816, serialNo: '2026_002',
  orderInfoSeq: 1101, prodPlanSeq: 553388,
  poYn: false, poStatus: 2000279001, isStop: false, poChk: false,
};

function check(name, cond, detail) {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!cond) process.exitCode = 1;
}

const pool = await getPool();

try {
  const specs = await querySpecStructures(pool);
  check('사양구조 마스터 조회', specs.length >= 50, `${specs.length}건 (실측 61)`);
  check('FE 굴절붐차 존재', specs.some((s) => s.BizUnit === 2 && s.SpecSeq === 2002042));

  const orders = await queryOrderInfo(pool, { bizUnit: 2, specSeq: 2002042, inOutCheckYN: true });
  check('생산계획 목록 조회', orders.length >= 10, `${orders.length}건 (실측 37)`);
  const target = orders.find((o) => o.SerialNo === '2026_002' && o.ModelName === 'EAP36');
  check('EAP36/2026_002 존재', !!target);
  check('OrderInfoSeq 일치', target?.OrderInfoSeq === 1101, String(target?.OrderInfoSeq));

  const t0 = Date.now();
  const bom = await queryPbom(pool, CASE);
  const sec = ((Date.now() - t0) / 1000).toFixed(1);
  check('PBOM 조회', bom.length >= 1000, `${bom.length}행 ${sec}s (실측 6,725행/13.1s)`);
  check('첫 행 매핑', bom[0]?.ItemNo === 'FA510-0014E' && bom[0]?.BOMLevel === '01',
    JSON.stringify({ ItemNo: bom[0]?.ItemNo, BOMLevel: bom[0]?.BOMLevel }));
  check('플래그 boolean 정규화', typeof bom[0]?.POYn === 'boolean');
  const chassis = bom.find((r) => r.ItemNo === 'FA110-0098');
  check('CHASSIS 행 — 구매여부/구매중단/계획일자',
    chassis?.POYn === true && chassis?.IsStop === true && chassis?.RequestDate === '2026-05-21',
    JSON.stringify({ POYn: chassis?.POYn, IsStop: chassis?.IsStop, RequestDate: chassis?.RequestDate }));
} catch (e) {
  check('스모크 실행 (예외 없음)', false, e.message);
} finally {
  await pool.close();
}

console.log(process.exitCode ? '== SMOKE FAIL ==' : '== SMOKE ALL PASS ==');
