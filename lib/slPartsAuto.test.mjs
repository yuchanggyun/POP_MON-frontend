// queryAvailStock 회귀 가드 — DB 미접속 유닛(fake pool로 SQL 문자열만 캡처·단언).
//
// 배경(왜 이 가드가 필요한가): 2026-07-28 커밋 1cc278f가 _TLGWHStock 창고재고 집계(Stk CTE)에
// FunctionWHSeq(기능창고) 화이트리스트 필터를 추가했다 — ERP 정본 `_SLGGetInOutStock`(QryType='S'
// =1007 실재고)과 동형으로, 본창고(FunctionWHSeq=0)는 항상 포함하고 기능창고는
// `_TDAWHSub` ⋈ `_TDASMinorValue`(MajorSeq=8002, Serl=1007, ValueText='1')에 있는 SMWHKind만
// 포함한다. 이 필터가 없으면 매출대기(785)/입고대기(790) 등 실재고가 아닌 기능창고까지 합산되어
// availQty가 왜곡된다(실측: 785 순증 +3,789 과대계상, 790 순증 -12,553 과소계상 — 782 자체 사례).
// 이 산식은 운영 게이트(INVOICE/DELV)가 **열린 상태**에서 자동화 대상(badge) 선정 근거로 쓰이므로,
// 리뷰 지적대로 이 CTE가 되돌려져도 `node --test`가 잡아내도록 회귀 가드를 추가한다.
// 근거 문서: docs/superpowers/specs/2026-07-15-sl-parts-auto-design.md §5,
//           frontend/lib/__smoke__/availStock.probe.mjs (_TDAWHSub/_TDASMinorValue 계약 실측)
//
// 방식: queryAvailStock은 서버 함수라 SQL 문자열을 직접 뽑기 어려우므로, fake pool(ksXmlWrite.test.mjs
// installFakeSqlDriver / slPartsAutoRun.test.mjs capturedSql 패턴과 동일 계열)로
// `pool.request().input(...).query(sqlText)` 호출의 sqlText를 가로채 필수 절만 정적으로 단언한다.
// (로직 자체는 건드리지 않음 — 함수 선언 앞에 `export` 1개만 추가해 테스트에서 직접 import 가능하게 함.)
import { test } from 'node:test';
import assert from 'node:assert';
import { queryAvailStock } from './slPartsAuto.mjs';

// pool.request().input().input()...query(sqlText) 체인만 모사하는 최소 fake pool.
function makeCapturingPool() {
  const captured = {};
  const pool = {
    request() {
      return {
        input(name, _type, value) {
          captured.inputs = captured.inputs || {};
          captured.inputs[name] = value;
          return this;
        },
        async query(sqlText) {
          captured.sql = sqlText;
          return { recordset: [] };
        },
      };
    },
  };
  return { pool, captured };
}

test('queryAvailStock — Stk CTE에 FunctionWHSeq 화이트리스트(본창고=0 OR _TDAWHSub⋈_TDASMinorValue 8002/1007/ValueText=1) SQL이 실제로 발행된다', async () => {
  const { pool, captured } = makeCapturingPool();
  await queryAvailStock(pool, '202601', []);

  assert.ok(captured.sql, 'query()가 호출되어 SQL이 캡처되어야 함');
  const sqlText = captured.sql;

  // 본창고는 항상 포함 + 기능창고는 화이트리스트 서브쿼리로만 포함(OR 구조) — 필터가 통째로
  // 제거되거나 "AND"로 바뀌면(본창고까지 걸러짐) 아래 매치가 깨진다.
  assert.match(
    sqlText, /S\.FunctionWHSeq = 0\s*\n\s*OR S\.FunctionWHSeq IN \(/,
    '본창고(FunctionWHSeq=0) OR 기능창고화이트리스트 서브쿼리 구조여야 함',
  );
  assert.match(sqlText, /_TDAWHSub WSub WITH \(NOLOCK\)/, '기능창고 마스터 _TDAWHSub 조인이 있어야 함');
  assert.match(sqlText, /_TDASMinorValue V WITH \(NOLOCK\)/, '코드값 테이블 _TDASMinorValue 조인이 있어야 함');
  assert.match(sqlText, /V\.MajorSeq = 8002/, 'MajorSeq=8002(창고기능구분 코드체계)여야 함');
  assert.match(sqlText, /V\.Serl\s*=\s*1007/, "Serl=1007(_SLGGetInOutStock QryType='S' 실재고 시점)여야 함");
  assert.match(sqlText, /V\.MinorSeq\s*=\s*WSub\.SMWHKind/, 'SMWHKind로 MinorSeq를 조인해야 함(범주 오류 방지 — WHSeq/FunctionWHSeq 리터럴 조인 금지)');
  assert.match(sqlText, /V\.ValueText = '1'/, "실재고 집계 대상 화이트리스트는 ValueText='1'만 포함해야 함");

  // Stk CTE는 그룹핑 이전에 FROM _TLGWHStock S (테이블 별칭 S)를 써야 위 조건이 같은 스코프에 걸린다.
  assert.match(sqlText, /FROM _TLGWHStock S WITH \(NOLOCK\)/, 'Stk CTE의 원천 테이블·별칭이 유지되어야 함');
});

test('queryAvailStock — excludeLines 빈 배열이어도 VALUES 최소 1행 no-op 방어(0,0) 유지 + 화이트리스트 SQL은 동일 발행', async () => {
  const { pool, captured } = makeCapturingPool();
  const map = await queryAvailStock(pool, '202601', []);
  assert.ok(captured.sql.includes('(0,0)'), 'excludeLines 빈 배열이면 VALUES(0,0) no-op 방어가 유지되어야 함');
  assert.match(captured.sql, /_TDAWHSub/, '빈 excludeLines 경로에서도 화이트리스트 필터가 발행되어야 함');
  assert.equal(map.size, 0, 'recordset이 빈 배열이면 빈 Map을 반환해야 함');
});
