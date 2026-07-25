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

// queryDivisionPbom: pending 분할(clamp=web-copy, general=tbd)은 DB 접근 전에 명확한 에러로 차단.
// pool=undefined로 호출해도 throw가 execQuerySp 호출 전에 발생해야 함(= DB 미접근 증거).
{
  await assert.rejects(
    () => queryDivisionPbom(undefined, 'clamp', {}),
    /clamp division not web-callable yet .*web-copy pending/,
    'clamp는 web-copy pending — 원본 EXEC 금지',
  );
}
{
  await assert.rejects(
    () => queryDivisionPbom(undefined, 'general', {}),
    /general division not web-callable yet .*tbd pending/,
    'general은 주 SP 미확정(tbd) — 이름을 지어내 호출 금지',
  );
}
{
  await assert.rejects(
    () => queryDivisionPbom(undefined, 'bogus', {}),
    /unknown division/,
    'queryDivisionPbom unknown division',
  );
}

console.log('bomHubQuery OK');
