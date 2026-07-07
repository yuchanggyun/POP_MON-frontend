// 쓰기 체인 유틸 단위 테스트 (node:test) — DB 미접속 (순수함수 + 게이트만)
// 실행: cd frontend && node --test lib/ksXmlWrite.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
import {
  MRP_WRITE_CHAINS, MRP_WRITE_SP_WHITELIST, isWriteEnabled,
  buildWriteEnvelope, recordsToRows, hasErrorRows, firstErrorMessage,
} from './ksXmlWrite.mjs';

test('체인 정의 — 5액션, K-WF 2단(체크→본처리) 순서 (agent2/agent4 실측)', () => {
  assert.deepEqual(Object.keys(MRP_WRITE_CHAINS).sort(),
    ['itemDelete', 'itemSave', 'mrpConfirm', 'mrpDelete', 'stkQtySum']);
  assert.deepEqual(MRP_WRITE_CHAINS.mrpDelete.map((s) => s.sp),
    ['EVDM_SPDBomHubMRPInfoCheck', 'EVDM_SPDBomHubMRPInfoUpdate']);
  assert.equal(MRP_WRITE_CHAINS.mrpDelete[1].input, 'previous');
  assert.equal(MRP_WRITE_SP_WHITELIST.size, 8); // 유니크 SP: ItemUpdate/ConCheck/Con/InfoCheck/InfoUpdate/ItemCheck/ItemDelete/StkQtySum
});

test('게이트 — MRP_WRITE_ENABLED 미설정/false면 차단', () => {
  delete process.env.MRP_WRITE_ENABLED;
  assert.equal(isWriteEnabled(), false);
  process.env.MRP_WRITE_ENABLED = 'false';
  assert.equal(isWriteEnabled(), false);
  process.env.MRP_WRITE_ENABLED = 'true';
  assert.equal(isWriteEnabled(), true);
  delete process.env.MRP_WRITE_ENABLED;
});

test('buildWriteEnvelope — CommonHeader 자동 + XML 이스케이프 + null 생략', () => {
  const xml = buildWriteEnvelope([{ WorkingTag: 'U', OrderSeq: 413, Remark: 'A&B<C>', FixQty: null }]);
  assert.ok(xml.startsWith('<ROOT><DataBlock2>'));
  assert.ok(xml.includes('<WorkingTag>U</WorkingTag>'));
  assert.ok(xml.includes('<IDX_NO>1</IDX_NO>'));
  assert.ok(xml.includes('<Status>0</Status>'));
  assert.ok(xml.includes('<Remark>A&amp;B&lt;C&gt;</Remark>'));
  assert.ok(!xml.includes('<FixQty>'), 'null 필드는 요소 생략');
});

test('recordsToRows — Date→YYYYMMDD, null 제거', () => {
  const rows = recordsToRows([{ OrderSeq: 413, CreateDate: new Date(2025, 3, 1), Nil: null }]);
  assert.equal(rows[0].CreateDate, '20250401');
  assert.ok(!('Nil' in rows[0]));
});

test('hasErrorRows / firstErrorMessage — Status≠0 판정 (agent2 표준 recordset)', () => {
  assert.equal(hasErrorRows([{ Status: 0 }, { Status: '0' }]), false);
  const bad = [{ Status: 0, Result: '' }, { Status: 1044, Result: '다음 작업이 진행되어서 변경,삭제할 수 없습니다.' }];
  assert.equal(hasErrorRows(bad), true);
  assert.equal(firstErrorMessage(bad), '다음 작업이 진행되어서 변경,삭제할 수 없습니다.');
});
