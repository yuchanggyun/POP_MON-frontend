// 실행: cd frontend && node lib/wmsQuery.test.mjs
import assert from 'node:assert';
import { escapeLike } from './wmsQuery.mjs';

assert.equal(escapeLike('AB_01'), 'AB\\_01');       // K-System 품번의 _ 는 와일드카드 오작동 원천
assert.equal(escapeLike('50%'), '50\\%');
assert.equal(escapeLike('a[1]'), 'a\\[1]');
assert.equal(escapeLike('C:\\x'), 'C:\\\\x');
assert.equal(escapeLike(''), '');
console.log('wmsQuery.test.mjs: ALL PASS');
