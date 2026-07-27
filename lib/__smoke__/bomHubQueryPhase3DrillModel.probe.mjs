/**
 * frontend/lib/__smoke__/bomHubQueryPhase3DrillModel.probe.mjs
 * 실행: cd frontend && node lib/__smoke__/bomHubQueryPhase3DrillModel.probe.mjs
 *
 * Phase 3 STEP 0 — /bom-hub-query UI 드릴 모델 확정 프로브.
 * 1) Evdm_TPDSpecD 구조: 주어진 SpecSeq에 대해 관리그룹(SpecSerl) 목록 + 표시명 컬럼 확인.
 * 2) queryDivisionPbom(pool,'cp',...)이 OrderInfoSeq=0(주문 무관)으로 동작하는지, 아니면
 *    실 OrderInfoSeq가 필요한지 실측(추측 금지).
 * READ-ONLY: 화이트리스트된 EVDM_SPDGroupStructure_CP_PBOMQuery만 EXEC. Evdm_TPDSpecD는 SELECT만.
 */
import { getPool } from '../db.mjs';
import { queryDivisionPbom } from '../bomHubQuery.mjs';

const pool = await getPool();

try {
  console.log('=== 1) CP 실키 동적 탐색 (TOP1, evdm_TPDSpecBomOrderBuyReq WHERE BizUnit=33) ===');
  const keyRow = (await pool.request().query(`
    SELECT TOP 1 BizUnit, SpecSeq, SpecSerl, OrderInfoSeq
      FROM evdm_TPDSpecBomOrderBuyReq WHERE BizUnit = 33 AND SpecSeq > 0 ORDER BY SpecSeq DESC`,
  )).recordset[0];
  console.log('  동적 발견 키:', keyRow);
  if (!keyRow) {
    console.log('CONCERN: BizUnit=33 실키 미발견 — 프로브 중단');
    process.exit(1);
  }

  console.log('\n=== 2) Evdm_TPDSpecD 컬럼 구조 ===');
  const cols = (await pool.request().query(
    `SELECT name, TYPE_NAME(user_type_id) AS type, is_nullable
       FROM sys.columns WHERE object_id = OBJECT_ID('Evdm_TPDSpecD') ORDER BY column_id`,
  )).recordset;
  if (cols.length === 0) {
    console.log('CONCERN: Evdm_TPDSpecD 테이블이 이 DB에 없음');
  } else {
    console.log(cols.map((c) => `${c.name}(${c.type}${c.is_nullable ? ',null' : ''})`).join(', '));
  }

  console.log(`\n=== 3) Evdm_TPDSpecD rows for SpecSeq=${keyRow.SpecSeq} (관리그룹 후보) ===`);
  const specDRows = (await pool.request().query(
    `SELECT * FROM Evdm_TPDSpecD WHERE SpecSeq = ${Number(keyRow.SpecSeq)} ORDER BY SpecSerl`,
  )).recordset;
  console.log(`rowCount=${specDRows.length}`);
  if (specDRows.length > 0) {
    console.log('첫 행 컬럼/값:', JSON.stringify(specDRows[0], null, 2));
    console.log('SpecSerl 목록(최대 10):', specDRows.slice(0, 10).map((r) => r.SpecSerl));
    console.log('탐색키 SpecSerl 포함 여부:', specDRows.some((r) => r.SpecSerl === keyRow.SpecSerl));
  }

  console.log('\n=== 4) queryDivisionPbom(cp) — 실 OrderInfoSeq ===');
  try {
    const rowsReal = await queryDivisionPbom(pool, 'cp', {
      companySeq: 1, bizUnit: keyRow.BizUnit, specSeq: keyRow.SpecSeq,
      specSerl: keyRow.SpecSerl, orderInfoSeq: keyRow.OrderInfoSeq,
    });
    console.log(`  OrderInfoSeq=${keyRow.OrderInfoSeq} (실값) → rowCount=${rowsReal.length}`);
  } catch (e) {
    console.log('  실 OrderInfoSeq 호출 예외:', e.message);
  }

  console.log('\n=== 5) queryDivisionPbom(cp) — OrderInfoSeq=0 (주문 무관 뷰 시도) ===');
  try {
    const rowsZero = await queryDivisionPbom(pool, 'cp', {
      companySeq: 1, bizUnit: keyRow.BizUnit, specSeq: keyRow.SpecSeq,
      specSerl: keyRow.SpecSerl, orderInfoSeq: 0,
    });
    console.log(`  OrderInfoSeq=0 → rowCount=${rowsZero.length}`);
    if (rowsZero.length > 0) console.log('  첫 행 샘플:', JSON.stringify(rowsZero[0], null, 2).slice(0, 500));
  } catch (e) {
    console.log('  OrderInfoSeq=0 호출 예외:', e.message);
  }

  console.log('\n=== 6) 다른 SpecSerl(같은 SpecSeq, 실키와 다른 관리그룹)로 실 OrderInfoSeq 재사용 시도 ===');
  const altSerl = specDRows.find((r) => r.SpecSerl !== keyRow.SpecSerl);
  if (altSerl) {
    try {
      const rowsAlt = await queryDivisionPbom(pool, 'cp', {
        companySeq: 1, bizUnit: keyRow.BizUnit, specSeq: keyRow.SpecSeq,
        specSerl: altSerl.SpecSerl, orderInfoSeq: keyRow.OrderInfoSeq,
      });
      console.log(`  SpecSerl=${altSerl.SpecSerl}(≠탐색키) + 실 OrderInfoSeq=${keyRow.OrderInfoSeq} → rowCount=${rowsAlt.length}`);
    } catch (e) {
      console.log('  대체 SpecSerl 호출 예외:', e.message);
    }
  } else {
    console.log('  이 SpecSeq는 관리그룹이 1개뿐 — 대체 SpecSerl 테스트 불가');
  }
} catch (e) {
  console.log('CONCERN: 예외 발생 —', e.message);
  console.error(e);
  process.exitCode = 1;
} finally {
  await pool.close();
}
