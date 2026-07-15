// 라이브 DB 스모크 — 수동 실행: cd frontend && node lib/__smoke__/specPrep.smoke.mjs
// READ-ONLY. 실측 기대값은 2026-07-16 기준이므로 데이터 변동 시 달라질 수 있다(경고만 출력).
import { getPool } from '../db.mjs';
import { queryPrepUnits, queryPrepUnitDetail, queryPrepPending } from '../specPrep.mjs';

const CP = { companySeq: 1, bizUnit: 1, specSeq: 2002055 }; // CPT / BOOM PUMP

const pool = await getPool();

const all = await queryPrepUnits(pool, { ...CP, openOnly: false });
const open = await queryPrepUnits(pool, { ...CP, openOnly: true });
console.log(`[1] 호기 전체=${all.length} (실측 259), 미출하=${open.length} (실측 149)`);
if (all.length === 0) throw new Error('호기 0건 — 조회 실패');

const withAgg = all.filter((u) => u.GroupRows > 0);
console.log(`[2] 집계 병합된 호기=${withAgg.length}, 예시=`, {
  SerialNo: withAgg[0]?.SerialNo, ModelName: withAgg[0]?.ModelName,
  SalesArea: withAgg[0]?.SalesArea, GroupRows: withAgg[0]?.GroupRows,
  WithItem: withAgg[0]?.WithItem, PuPending: withAgg[0]?.PuPending,
});
if (withAgg.length === 0) throw new Error('집계 병합 실패 — OrderInfoSeq 키 불일치 의심');

const detail = await queryPrepUnitDetail(pool, { ...CP, orderInfoSeq: withAgg[0].OrderInfoSeq });
console.log(`[3] 호기 상세 행수=${detail.length} (실측 506 근방)`);
const kinds = [...new Set(detail.map((d) => d.GroupKindName).filter(Boolean))];
console.log(`[3] 구분 종류=`, kinds);
if (detail.length > 600) throw new Error(`상세 ${detail.length}행 — _TDAUMinor fan-out 의심(복합키 조인 확인)`);

const pending = await queryPrepPending(pool, { ...CP, page: 1, pageSize: 50 });
console.log(`[4] 미조치 total=${pending.total} (실측 5,146), 1페이지=${pending.rows.length}`);
console.log(`[4] 예시=`, {
  SerialNo: pending.rows[0]?.SerialNo, ControlNo: pending.rows[0]?.ControlNo,
  GroupKindName: pending.rows[0]?.GroupKindName, ItemNo: pending.rows[0]?.ItemNo,
});

await pool.close();
console.log('\n[smoke ok]');
