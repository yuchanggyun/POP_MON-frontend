// 라이브 NET-ZERO 스모크 — 수동: cd frontend && node lib/__smoke__/specPrepWrite.smoke.mjs
// INSERT→검증→삭제(순삭제)로 잔재 0. Task 2 DDL 실행 후에만 동작.
// 실제 존재하는 (OrderInfoSeq, SpecSerl) 하나를 골라 쓴다.
import { getPool, sql } from '../db.mjs';
import { savePrepItem } from '../specPrepWrite.mjs';

const CP = { companySeq: 1 };
const TEST_USER = 603;
const pool = await getPool();

// 대상 관리그룹 1개 (CP BOOM PUMP 미출하 호기의 첫 SpecD 행)
const pick = (await pool.request().query(`
  SELECT TOP 1 O.OrderInfoSeq, D.SpecSerl
  FROM Evdm_TPDSpecOrderInfo O
  JOIN Evdm_TPDSpecD D ON D.CompanySeq=O.CompanySeq AND D.BizUnit=O.BizUnit AND D.SpecSeq=O.SpecSeq
  WHERE O.CompanySeq=1 AND O.BizUnit=1 AND O.SpecSeq=2002055
    AND LTRIM(RTRIM(ISNULL(O.DvDate,'')))=''
  ORDER BY O.OrderInfoSeq, D.SpecSerl`)).recordset[0];
if (!pick) throw new Error('대상 관리그룹 없음');
const key = { companySeq: 1, orderInfoSeq: pick.OrderInfoSeq, specSerl: pick.SpecSerl };
console.log('[0] 대상:', key);

// 사전: 이 키가 비어있어야 순수 NET-ZERO (이미 있으면 스킵)
const pre = (await pool.request()
  .input('c', sql.Int, 1).input('o', sql.Int, key.orderInfoSeq).input('s', sql.Int, key.specSerl)
  .query('SELECT COUNT(*) n FROM EVDM_TPDSpecPrepItem WHERE CompanySeq=@c AND OrderInfoSeq=@o AND SpecSerl=@s')).recordset[0].n;
if (pre > 0) throw new Error('대상 키에 이미 데이터 존재 — 다른 키로 테스트할 것(순삭제 안전 위해)');

try {
  // INSERT (신규 → 이력 2건: PrepStatus, PendingReason)
  const r1 = await savePrepItem(pool, { ...key, prepStatus: 30, pendingReason: 'SMOKE 검토중', replyNote: '', ownerUserSeq: null, dueDate: '' }, TEST_USER);
  console.log('[1] 신규 저장 changed =', r1.changed, '(기대 2)');
  if (r1.changed !== 2) throw new Error(`이력 ${r1.changed} (기대 2)`);

  // UPDATE (사유 변경 → 이력 1건)
  const r2 = await savePrepItem(pool, { ...key, prepStatus: 30, pendingReason: 'SMOKE 확정', replyNote: '', ownerUserSeq: null, dueDate: '' }, TEST_USER);
  console.log('[2] 수정 저장 changed =', r2.changed, '(기대 1)');
  if (r2.changed !== 1) throw new Error(`이력 ${r2.changed} (기대 1)`);

  // 검증: PrepItem 1행, PrepLog 3행
  const cntI = (await pool.request().input('c',sql.Int,1).input('o',sql.Int,key.orderInfoSeq).input('s',sql.Int,key.specSerl)
    .query('SELECT COUNT(*) n FROM EVDM_TPDSpecPrepItem WHERE CompanySeq=@c AND OrderInfoSeq=@o AND SpecSerl=@s')).recordset[0].n;
  const cntL = (await pool.request().input('c',sql.Int,1).input('o',sql.Int,key.orderInfoSeq).input('s',sql.Int,key.specSerl)
    .query('SELECT COUNT(*) n FROM EVDM_TPDSpecPrepLog WHERE CompanySeq=@c AND OrderInfoSeq=@o AND SpecSerl=@s')).recordset[0].n;
  console.log(`[3] PrepItem=${cntI}(기대1) PrepLog=${cntL}(기대3)`);
  if (cntI !== 1 || cntL !== 3) throw new Error('행수 불일치');
} finally {
  // 순삭제 (NET-ZERO 복원) — 단언 실패 시에도 반드시 실행
  await pool.request().input('c',sql.Int,1).input('o',sql.Int,key.orderInfoSeq).input('s',sql.Int,key.specSerl)
    .query('DELETE FROM EVDM_TPDSpecPrepLog WHERE CompanySeq=@c AND OrderInfoSeq=@o AND SpecSerl=@s; DELETE FROM EVDM_TPDSpecPrepItem WHERE CompanySeq=@c AND OrderInfoSeq=@o AND SpecSerl=@s;');
}

const post = (await pool.request().input('c',sql.Int,1).input('o',sql.Int,key.orderInfoSeq).input('s',sql.Int,key.specSerl)
  .query('SELECT COUNT(*) n FROM EVDM_TPDSpecPrepItem WHERE CompanySeq=@c AND OrderInfoSeq=@o AND SpecSerl=@s')).recordset[0].n;
console.log(`[4] 삭제 후 PrepItem=${post}(기대0) — NET-ZERO 복원`);
if (post !== 0) throw new Error('NET-ZERO 복원 실패');

await pool.close();
console.log('\n[smoke ok] NET-ZERO');
