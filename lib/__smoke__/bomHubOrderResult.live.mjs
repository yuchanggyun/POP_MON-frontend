/**
 * frontend/lib/__smoke__/bomHubOrderResult.live.mjs
 * STEP 0 probe (Phase 4 Task 4.1) — queryOrderResult 실호출로 실제 반환 컬럼/행수를 확인한다.
 * SP는 3-recordset 피벗(#DynamicColunmSet/#DynamicFixDataSet/#DynamicDataSet)이라 컬럼을 가정할 수 없음 —
 * 그리드를 짓기 전에 반드시 실행해 조립 결과를 눈으로 확인한다.
 * 실행: cd frontend && node lib/__smoke__/bomHubOrderResult.live.mjs
 *
 * 동적 키 탐색 근거: Evdm_TPDSpecOrderInfo에서 CompanySeq=1·ItemSeq NOT NULL(SP의 #OrderItem 조인 조건과 동일)
 * 조합을 GROUP BY로 찾음 — 임의 TOP1(ItemSeq 무관)은 SP 내부 필터에서 전부 0행으로 걸러짐 (1차 시도로 확인됨).
 */
import { getPool } from '../db.mjs';
import { queryOrderResult } from '../bomHubOrderResult.mjs';

const pool = await getPool();

const candidates = (await pool.request().query(`
  SELECT TOP 5 CompanySeq, BizUnit, SpecSeq, COUNT(*) c, MAX(TargetDvDate) maxDate
  FROM Evdm_TPDSpecOrderInfo
  WHERE CompanySeq = 1 AND ISNULL(ItemSeq,0) <> 0
  GROUP BY CompanySeq, BizUnit, SpecSeq
  ORDER BY c DESC
`)).recordset;

if (!candidates.length) {
  console.log('실키 미발견 — Evdm_TPDSpecOrderInfo(ItemSeq 有) 빈 결과');
  await pool.close();
  process.exit(1);
}

let found = false;
for (const key of candidates) {
  const fDate = (key.maxDate && key.maxDate.length === 8) ? key.maxDate : '20260726';
  const { columns, rows } = await queryOrderResult(pool, { bizUnit: key.BizUnit, specSeq: key.SpecSeq, fDate });
  const nonEmptyCells = rows.reduce((n, r) => n + columns.filter((c) => r[c.key] !== null).length, 0);
  console.log(`bizUnit=${key.BizUnit} specSeq=${key.SpecSeq} fDate='${fDate}' → columns=${columns.length} rows=${rows.length} nonEmptyCells=${nonEmptyCells}`);
  if (rows.length > 0) {
    console.log('  column labels:', columns.map((c) => c.label));
    console.log('  sample rows (first 3):', JSON.stringify(rows.slice(0, 3), null, 2));
    found = true;
    break;
  }
}

if (!found) console.log('\n모든 후보 키에서 0행 — 수동 키 확인 필요');

await pool.close();
process.exit(0);
