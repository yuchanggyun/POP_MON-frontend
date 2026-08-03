// 실행: cd frontend && node lib/wmsLocationWrite.test.mjs
import assert from 'node:assert';
import { validateLocationInput, isWmsWriteEnabled } from './wmsLocationWrite.mjs';

// 게이트 기본 OFF
delete process.env.WMS_WRITE_ENABLED;
assert.equal(isWmsWriteEnabled(), false);
process.env.WMS_WRITE_ENABLED = 'true';
assert.equal(isWmsWriteEnabled(), true);

// 정상 입력
assert.deepEqual(validateLocationInput({
  whSeq: 782, zone: 'A', rack: '16', cell: 'A4', levelNo: '1', locationType: 1,
}), { ok: true });
// 코드 조립 결과가 정규식 위반이면 거부 (소문자 zone)
assert.equal(validateLocationInput({ whSeq: 782, zone: 'a', rack: '16', cell: 'A4', levelNo: '1', locationType: 1 }).code, 'BAD_CODE');
// whSeq 없음 / locationType 범위 밖
assert.equal(validateLocationInput({ zone: 'A', rack: '16', cell: 'A4', levelNo: '1', locationType: 1 }).code, 'BAD_WH');
assert.equal(validateLocationInput({ whSeq: 782, zone: 'A', rack: '16', cell: 'A4', levelNo: '1', locationType: 7 }).code, 'BAD_TYPE');

// 폐기 status 직접 지정은 saveLocation 경로에서 거부
assert.equal(validateLocationInput({ whSeq: 782, zone: 'A', rack: '16', cell: 'A4', levelNo: '1', locationType: 1, status: 9 }).code, 'BAD_STATUS');
// 확정(1)·초안(0)·미지정은 허용
for (const s of [0, 1, undefined]) {
  assert.equal(validateLocationInput({ whSeq: 782, zone: 'A', rack: '16', cell: 'A4', levelNo: '1', locationType: 1, status: s }).ok, true, `status=${s}`);
}

// I-2 시나리오 그대로 — rack에 열이 붙은 입력('16A')은 조합 정규식 우회 없이 구성요소 단에서 거부
assert.equal(validateLocationInput({ whSeq: 782, zone: 'A', rack: '16A', cell: '4', levelNo: '1', locationType: 1 }).code, 'BAD_CODE');

console.log('wmsLocationWrite.test.mjs: ALL PASS');
