// WMS 코드 파서 단위테스트 — DB 무관. 실행: cd frontend && node lib/wmsCodes.test.mjs
import assert from 'node:assert';
import { parseLegacyLocation, buildLocationCode, isValidLocationCode, DUMMY_LOCATIONS, validateCodeParts } from './wmsCodes.mjs';

// 하이픈형(코퍼스 65.4%): A16A4-1 = Zone A, 렉 16, 열+위치 A4, 단 1
assert.deepEqual(parseLegacyLocation('A16A4-1'),
  { group: 'HYPHEN', zone: 'A', rack: '16', cell: 'A4', levelNo: '1' });
// C02 렉의 위치 2자리 변형(8자, 실측 25건 전부 이 형)도 같은 룰로
assert.deepEqual(parseLegacyLocation('C02A03-1'),
  { group: 'HYPHEN', zone: 'C', rack: '02', cell: 'A03', levelNo: '1' });
// 무하이픈형(33.0%): D02B01 = 단 미상 → levelNo '0'
assert.deepEqual(parseLegacyLocation('D02B01'),
  { group: 'PLAIN', zone: 'D', rack: '02', cell: 'B01', levelNo: '0' });
// 더미 4값(품목 51.3%) — 구문상 파싱 가능해도 반드시 DUMMY 선판정
for (const d of ['P01P2-1', 'P00P00', 'P01P00', 'P00P01']) {
  assert.equal(parseLegacyLocation(d).group, 'DUMMY', d);
  assert.ok(DUMMY_LOCATIONS.has(d));
}
// B01-M1 예외(15건) — 보조 룰
assert.deepEqual(parseLegacyLocation('B01-M1'),
  { group: 'B01M', zone: 'B', rack: '01', cell: 'M1', levelNo: '0' });
// 미분류 2건은 UNPARSED (수작업 대상)
assert.equal(parseLegacyLocation('B222-5003E').group, 'UNPARSED');
assert.equal(parseLegacyLocation('D03E11_').group, 'UNPARSED');
// 공백·빈값
assert.equal(parseLegacyLocation('  ').group, 'UNPARSED');

// 코드 조립·검증 (스펙 §2.1: {WH}-{Zone}-{Rack}{Cell}-{LevelNo})
assert.equal(buildLocationCode(782, { zone: 'A', rack: '16', cell: 'A4', levelNo: '1' }), '782-A-16A4-1');
assert.equal(buildLocationCode(782, { zone: 'D', rack: '02', cell: 'B01', levelNo: '0' }), '782-D-02B01-0');
assert.ok(isValidLocationCode('782-A-16A4-1'));
assert.ok(isValidLocationCode('782-S-01-0'));      // STAGE 특수 로케이션(cell 없음 허용)
assert.ok(!isValidLocationCode('A16A4-1'));         // 창고 접두 없으면 거부
assert.ok(!isValidLocationCode('782-a-16A4-1'));    // 소문자 거부

// B01M 렉 1자리 변형(실측 5건: B1-C2 등) — 렉을 2자리로 정규화
assert.deepEqual(parseLegacyLocation('B1-C2'),
  { group: 'B01M', zone: 'B', rack: '01', cell: 'C2', levelNo: '0' });
// 렉 3자리는 여전히 UNPARSED (B222-5003E 오입력 보존)
assert.equal(parseLegacyLocation('B222-5003E').group, 'UNPARSED');
// 소문자는 여전히 UNPARSED
assert.equal(parseLegacyLocation('a15f4-3').group, 'UNPARSED');

// I-2: 구성요소 개별 검증 — 최종리뷰 지적(조합 정규식만으로는 rack에 열이 붙은 입력을 못 잡음)
assert.equal(validateCodeParts({ zone: 'A', rack: '16', cell: 'A4', levelNo: '1' }).ok, true);
assert.deepEqual(validateCodeParts({ zone: 'A', rack: '16A', cell: 'A4', levelNo: '1' }), { ok: false, part: 'rack' });
assert.equal(validateCodeParts({ zone: 'A', rack: '1', cell: 'A4', levelNo: '1' }).ok, false);
assert.equal(validateCodeParts({ zone: 'AB', rack: '16', cell: 'A4', levelNo: '1' }).ok, false);

console.log('wmsCodes.test.mjs: ALL PASS');
