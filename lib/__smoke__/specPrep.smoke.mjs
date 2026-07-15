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
// IsOpen 은 JS에서 u.DvDate 로 판정(SP 프로젝션 의존) — DvDate 가 프로젝션에서 빠지면 전량 open이
// 되어 openOnly 필터가 조용히 no-op 된다. 149 하드코딩 대신 "필터가 실제로 걸러내는가"만 검증한다.
if (!(open.length > 0 && open.length < all.length)) {
  throw new Error(`openOnly 필터 무력화 의심 — open=${open.length}, all=${all.length} (0<open<all 이어야 함)`);
}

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
console.log(`[4] 미조치 total=${pending.total} (실측 1,176 — 규칙 C), 1페이지=${pending.rows.length}`);
console.log(`[4] 예시=`, {
  SerialNo: pending.rows[0]?.SerialNo, ControlNo: pending.rows[0]?.ControlNo,
  GroupKindName: pending.rows[0]?.GroupKindName, ItemNo: pending.rows[0]?.ItemNo,
});
if (pending.total === 0) throw new Error('미조치 0건 — 판정식 붕괴 의심');
if (pending.total > 2000) throw new Error(`미조치 ${pending.total}건 — 구 규칙(ItemNo 비어있지 않음)으로 회귀했는지 확인(구값 5,146)`);

// [4b] SQL_UNIT_AGG(PuPending)과 PENDING_SOURCE 는 IsRealItem 을 독립적으로 두 번 구현한다 —
// 서로 엇나가지 않는지 상시 검증. 단, PENDING_SOURCE 는 미출하 한정이므로 open 호기로만 합산한다.
const openPuPendingSum = open.reduce((acc, u) => acc + (Number(u.PuPending) || 0), 0);
console.log(`[4b] open 호기 PuPending 합계=${openPuPendingSum} vs pending.total=${pending.total} (일치해야 함)`);
if (openPuPendingSum !== pending.total) {
  throw new Error(`SQL_UNIT_AGG.PuPending 합계(${openPuPendingSum}) ≠ PENDING_SOURCE.total(${pending.total}) — 두 IsRealItem 구현 불일치`);
}

// [5] 페이지네이션 회귀 — 2페이지가 1페이지와 다른 행을 주는가 (rn 윈도우 검증)
const p2 = await queryPrepPending(pool, { ...CP, page: 2, pageSize: 50 });
const overlap = p2.rows.filter((r) => pending.rows.some((a) => a.OrderInfoSeq === r.OrderInfoSeq && a.ControlNo === r.ControlNo)).length;
console.log(`[5] 2페이지=${p2.rows.length}행, 1페이지와 중복=${overlap} (0이어야 정상)`);
if (p2.rows.length === 0) throw new Error('2페이지 0행 — rn 윈도우 오류');
if (overlap > 0) throw new Error(`2페이지가 1페이지와 ${overlap}행 중복 — rn 윈도우/정렬 타이 오류`);

// [6] 범위 밖 페이지에서도 total 은 진실을 말해야 한다 (구버그 회귀 가드)
const far = await queryPrepPending(pool, { ...CP, page: 9999, pageSize: 50 });
console.log(`[6] page=9999 → rows=${far.rows.length}, total=${far.total}`);
if (far.rows.length !== 0) throw new Error('범위 밖 페이지가 행을 반환');
if (far.total !== pending.total) throw new Error(`범위 밖 페이지에서 total 이 ${far.total} (기대 ${pending.total}) — 건수를 페이지 행에서 읽는 버그 재발`);

await pool.close();
console.log('\n[smoke ok]');
