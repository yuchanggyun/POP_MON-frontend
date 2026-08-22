// 실행: cd frontend && node lib/wmsTransWrite.test.mjs
import assert from 'node:assert';
import { validateTransInput, TRANS_RULES } from './wmsTransWrite.mjs';

const UUID = '01234567-89ab-4cde-8f01-23456789abcd';
const base = { clientReqId: UUID, itemSeq: 17863, qty: 3 };

// 정상 3형
assert.equal(validateTransInput({ ...base, transType: 'PUTAWAY', toLocationSeq: 10 }).ok, true);
assert.equal(validateTransInput({ ...base, transType: 'MOVE', fromLocationSeq: 10, toLocationSeq: 11 }).ok, true);
assert.equal(validateTransInput({ ...base, transType: 'PICK', fromLocationSeq: 10 }).ok, true);
// EXCEPTION: from+reason 필수, 재고 무변동 룰
assert.equal(validateTransInput({ ...base, transType: 'EXCEPTION', fromLocationSeq: 10, reason: '실물 위치 불일치' }).ok, true);
assert.equal(validateTransInput({ ...base, transType: 'EXCEPTION', fromLocationSeq: 10 }).code, 'BAD_REASON');
// 룰 위반
assert.equal(validateTransInput({ ...base, transType: 'PUTAWAY', fromLocationSeq: 9, toLocationSeq: 10 }).code, 'BAD_FROM'); // 금지 존재
assert.equal(validateTransInput({ ...base, transType: 'PICK' }).code, 'BAD_FROM');                                            // 필수 누락
assert.equal(validateTransInput({ ...base, transType: 'MOVE', fromLocationSeq: 10, toLocationSeq: 10 }).code, 'BAD_TO');      // from=to
// 값 검증
assert.equal(validateTransInput({ ...base, transType: 'PICK', fromLocationSeq: 10, qty: 0 }).code, 'BAD_QTY');
assert.equal(validateTransInput({ ...base, transType: 'PICK', fromLocationSeq: 10, qty: -1 }).code, 'BAD_QTY');
assert.equal(validateTransInput({ ...base, transType: 'PICK', fromLocationSeq: 10, qty: 1.123456 }).code, 'BAD_QTY'); // 소수 6자리
assert.equal(validateTransInput({ ...base, transType: 'PICK', fromLocationSeq: 10, clientReqId: 'abc' }).code, 'BAD_REQID');
assert.equal(validateTransInput({ ...base, transType: 'DELETE', fromLocationSeq: 10 }).code, 'BAD_TYPE');
assert.equal(validateTransInput({ ...base, transType: 'PICK', fromLocationSeq: 10, lotNo: 'L'.repeat(31) }).code, 'BAD_LOT');
assert.equal(Object.keys(TRANS_RULES).length, 4);
console.log('wmsTransWrite.test.mjs: ALL PASS');
