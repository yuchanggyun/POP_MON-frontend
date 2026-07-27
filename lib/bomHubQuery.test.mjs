// frontend/lib/bomHubQuery.test.mjs
// 순수 로직 단위테스트 — DB 무관. Phase1 Task1.2 TDD RED→GREEN.
// 실행: cd frontend && node lib/bomHubQuery.test.mjs
import { buildPbomFields, queryDivisionPbom } from './bomHubQuery.mjs';
import assert from 'node:assert';

// buildPbomFields('cp', ...) — CP는 serial-based 5필드(CompanySeq/BizUnit/SpecSeq/SpecSerl/OrderInfoSeq).
// 호기별(/bom-hub)의 ModelSeq/SerialNo/ProdPlanSeq 세트가 아니다 — 혼동 방지를 위해 명시 검증.
{
  const f = buildPbomFields('cp', {
    companySeq: 1, bizUnit: 33, specSeq: 2002240, specSerl: 13, orderInfoSeq: 1354,
  });
  assert.deepEqual(f, { CompanySeq: 1, BizUnit: 33, SpecSeq: 2002240, SpecSerl: 13, OrderInfoSeq: 1354 });
  assert.equal(Object.keys(f).length, 5, 'CP는 정확히 5필드(ModelSeq/SerialNo/ProdPlanSeq 없음)');
}

// companySeq 미지정 시 기본값 1 (기존 execQuerySp 관행과 동일)
{
  const f = buildPbomFields('cp', { bizUnit: 1, specSeq: 2002057, specSerl: 9, orderInfoSeq: 129 });
  assert.equal(f.CompanySeq, 1);
}

// unknown division → throw
assert.throws(() => buildPbomFields('bogus', {}), /unknown division/, 'buildPbomFields unknown division');

// queryDivisionPbom: 3개 분할(cp/clamp/general) 전부 web-callable — 남은 가드는 unknown division뿐.
// clamp/general 모두 _WEB 배포+검증 완료(pending=false)라 pending 가드에 걸리지 않는다 — 여기서는
// pool=undefined이므로 가드를 통과하면 실제 execQuerySp(→ pool.request 호출)에서 별도 에러가 나는지만
// 확인(= pending 에러가 아님을 증거로).
{
  await assert.rejects(
    () => queryDivisionPbom(undefined, 'clamp', {
      companySeq: 1, bizUnit: 7, specSeq: 2002230, specSerl: 2, orderInfoSeq: 1752,
    }),
    (err) => !/not web-callable yet/.test(err.message),
    'clamp는 이제 web-callable — pending 에러가 아닌 다른 에러(pool 없음)여야 함',
  );
}
{
  await assert.rejects(
    () => queryDivisionPbom(undefined, 'general', {
      companySeq: 1, bizUnit: 2, specSeq: 2002225, specSerl: 40, orderInfoSeq: 449,
    }),
    (err) => !/not web-callable yet/.test(err.message),
    'general도 이제 web-callable — pending 에러가 아닌 다른 에러(pool 없음)여야 함',
  );
}
{
  await assert.rejects(
    () => queryDivisionPbom(undefined, 'bogus', {}),
    /unknown division/,
    'queryDivisionPbom unknown division — 알 수 없는 분할은 여전히 차단',
  );
}

console.log('bomHubQuery OK');
